/**
 * The walk of the sample of the app (openspec `visual-permissions`, design
 * decision 8): `npm run check:permission-sample`.
 *
 * It builds the web app, serves the built files from this script (no API, no
 * database, no sign-in), and opens them in a headless browser:
 *
 * 1. The sample alone. Every permission of `DRAWN_PERMISSIONS` is opened at
 *    its address. The walk fails, and names the permission, when no element of
 *    the page carries it; it fails when the sample sends any `/api` request;
 *    and it fails when a screen asks for something that has no fictional
 *    answer.
 * 2. The page of a person, with the few `/api` answers it needs given by this
 *    script. It checks that the sample and the box of rows share the list of
 *    permissions, that a press on a part saves the permission with the ones it
 *    needs, that the bar gives the open place, and that a viewer who may not
 *    change access changes nothing.
 *
 * Flags: `--no-build` uses the files already in web/dist; `--shots <folder>`
 * saves a picture of every address; `--only <text>` opens only the addresses
 * that contain the text.
 */
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright';
import { PERMISSION_SECTIONS, PERMISSIONS, PRESET_SEES_EVERYTHING } from '../src/api/permissions/catalog.js';
import { DRAWN_PERMISSIONS } from '../web/src/sample/drawnPermissions.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIST = join(ROOT, 'web', 'dist');
const SAMPLE_PATH = '/permission-sample';

const args = process.argv.slice(2);
const flag = (name: string): boolean => args.includes(name);
const option = (name: string): string | null => {
  const at = args.indexOf(name);
  return at >= 0 ? (args[at + 1] ?? null) : null;
};
const shots = option('--shots');
const only = option('--only');

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

/** Serves web/dist: a file when the path names one, the app's page for any other path, and 404 for `/api`. */
function serve(): Promise<Server> {
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/');
    if (path.startsWith('/api/')) {
      res.writeHead(404, { 'Content-Type': 'application/json' }).end('{"error":"no api in this check"}');
      return;
    }
    const file = normalize(join(DIST, path));
    const target = file.startsWith(DIST) && existsSync(file) && statSync(file).isFile() ? file : join(DIST, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[extname(target)] ?? 'application/octet-stream' });
    createReadStream(target).pipe(res);
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done(server)));
}

const failures: string[] = [];
const fail = (text: string): void => {
  failures.push(text);
  console.log(`  FAIL ${text}`);
};

/** A name for a picture file from an address. */
const fileName = (hash: string): string => hash.replace(/^#\/?/, '').replace(/%40/g, '@').replace(/[^a-zA-Z0-9@._-]+/g, '_') || 'overview';

async function walkSample(browser: Browser, origin: string): Promise<void> {
  // One visit per address and list of places to open: the permissions drawn there are checked together.
  const visits = new Map<string, { hash: string; open: readonly string[]; keys: string[] }>();
  for (const [key, drawn] of Object.entries(DRAWN_PERMISSIONS)) {
    if (only && !drawn.hash.includes(only)) continue;
    const id = `${drawn.hash} ${(drawn.open ?? []).join('>')}`;
    const visit = visits.get(id) ?? { hash: drawn.hash, open: drawn.open ?? [], keys: [] };
    visit.keys.push(key);
    visits.set(id, visit);
  }

  for (const visit of visits.values()) {
    const label = `${visit.hash}${visit.open.length > 0 ? ` (open: ${visit.open.join(', ')})` : ''}`;
    console.log(`sample ${label}`);
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/')) fail(`${label}: the sample sent a request to the server: ${request.method()} ${request.url()}`);
    });
    page.on('console', (message) => {
      const text = message.text();
      if (text.startsWith('[sample] no fixture:')) fail(`${label}: ${text}`);
    });
    page.on('pageerror', (error) => fail(`${label}: the page threw: ${error.message}`));

    await page.goto(`${origin}${SAMPLE_PATH}${visit.hash}`);
    try {
      for (const place of visit.open) await page.locator(`[data-permission="${place}"].perm-place > *`).first().click({ timeout: 8000 });
    } catch {
      fail(`${label}: a place to open first is not shown`);
    }
    for (const key of visit.keys) {
      try {
        await page.locator(`[data-permission="${key}"] > *`).first().waitFor({ state: 'visible', timeout: 8000 });
      } catch {
        fail(`${key}: no part of the sample carries it at ${label}`);
      }
    }
    // Let the last requests of the screen finish, so a missing fictional answer is seen.
    await page.waitForTimeout(400);
    if (shots) {
      mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: join(shots, `${fileName(visit.hash)}${visit.open.length > 0 ? `__${visit.open.join('_')}` : ''}.png`), fullPage: true });
    }
    await page.close();
  }
}

const PERSON_ID = '00000000-0000-4000-8000-00000000beef';

interface Saved {
  admin: boolean;
  fullAdmin: boolean;
  permissions: string[];
}

/** Opens the page of a person with the `/api` answers it needs, and returns the page and the saves it sent. */
async function openPersonPage(browser: Browser, origin: string, viewer: 'full' | 'limited', held: string[], personLevel: 'limited' | 'full' = 'limited'): Promise<{ page: Page; saves: Saved[] }> {
  const saves: Saved[] = [];
  let stored = held;
  let level = personLevel;
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', (error) => fail(`person page: the page threw: ${error.message}`));
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname === '/api/me')
      return json({
        authenticated: true,
        user: { id: 'viewer', email: 'owner@example.com', name: 'Owner', pictureUrl: null },
        isAdmin: viewer === 'full',
        adminLevel: viewer,
        permissions: viewer === 'limited' ? ['screen.permissions'] : undefined,
        whitelisted: true,
      });
    if (url.pathname === '/api/admin/permissions/catalog') return json({ sections: PERMISSION_SECTIONS, permissions: PERMISSIONS, preset: PRESET_SEES_EVERYTHING });
    if (url.pathname === '/api/admin/people')
      return json({
        people: [
          { key: PERSON_ID, userId: PERSON_ID, email: 'new.admin@example.com', name: 'New Admin', hebrewName: null, signedIn: true, adminLevel: level, permissions: level === 'limited' ? stored : [], accountant: false, agents: [], staffOf: null, createdAt: new Date().toISOString() },
        ],
        total: 1,
      });
    if (url.pathname === `/api/admin/users/${PERSON_ID}/permissions` && request.method() === 'PUT') {
      const body = request.postDataJSON() as Saved;
      saves.push(body);
      stored = body.permissions;
      level = body.fullAdmin ? 'full' : 'limited';
      return json({ userId: PERSON_ID, ...body });
    }
    // The shell's own small requests (the red bar, the counts): nothing to show.
    if (url.pathname === '/api/admin/llm-outage') return json({ holds: {}, clientsWaiting: 0 });
    return json({}, 404);
  });
  await page.goto(`${origin}/#/permissions/${PERSON_ID}`);
  await page.locator('iframe.perm-sample-frame').waitFor({ state: 'visible', timeout: 10000 });
  return { page, saves };
}

async function checkPersonPage(browser: Browser, origin: string): Promise<void> {
  console.log('person page: a full admin changes the access of a limited admin');
  const { page, saves } = await openPersonPage(browser, origin, 'full', ['screen.accountants']);
  const frame = page.frameLocator('iframe.perm-sample-frame');
  const sameSet = (got: string[] | undefined, want: string[]) => got !== undefined && got.length === want.length && want.every((key) => got.includes(key));

  // The held tab has the full line, a tab that is not held the broken one.
  await frame.locator('[data-permission="screen.accountants"].perm-held').first().waitFor({ timeout: 10000 });
  await frame.locator('[data-permission="screen.audit"].perm-off').first().waitFor({ timeout: 10000 });

  // The box holds exactly the permissions the sample does not draw.
  await page.locator('.person-section-top').click();
  const boxNames = await page.locator('.person-rows .person-row-name').allTextContents();
  const wantNames = PERMISSIONS.filter((row) => !(row.key in DRAWN_PERMISSIONS)).map((row) => row.nameHe);
  if (boxNames.length !== wantNames.length || wantNames.some((name, i) => boxNames[i] !== name)) fail(`person page: the box shows ${boxNames.length} rows, and ${wantNames.length} permissions are not drawn`);
  for (const key of Object.keys(DRAWN_PERMISSIONS)) if (key.startsWith('data.')) fail(`${key}: an analysis data permission is listed as drawn`);

  // The bar is above the frame, and the frame shows no scroll bar of its own.
  await frame.locator('[data-permission="screen.accountants"].perm-place > *').first().click();
  await page.locator('.perm-sample-bar-name', { hasText: PERMISSIONS.find((row) => row.key === 'screen.accountants')!.nameHe }).waitFor({ timeout: 8000 });
  // Measured at the top of the page: lower down the bar stays in view over the sample.
  await page.locator('.admin-main').evaluate((el) => el.scrollTo(0, 0));
  const barBottom = await page.locator('.perm-sample-bar').evaluate((el) => el.getBoundingClientRect().bottom);
  const frameTop = await page.locator('iframe.perm-sample-frame').evaluate((el) => el.getBoundingClientRect().top);
  if (barBottom > frameTop) fail('person page: the bar is not above the sample');
  await page.waitForTimeout(500);
  const scrolls = await frame.locator('html').evaluate((el) => el.scrollHeight > el.clientHeight + 1);
  if (scrolls) fail('person page: the sample is longer than its frame, so it would scroll inside');

  // A press on a part gives its permission, and nothing of the real control runs.
  await frame.locator('[data-permission="accountants.add"] > *').first().click();
  await page.waitForTimeout(400);
  if (!sameSet(saves.at(-1)?.permissions, ['screen.accountants', 'accountants.add'])) fail(`person page: pressing "add" saved ${JSON.stringify(saves.at(-1))}`);
  if ((await frame.locator('.modal').count()) > 0) fail('person page: pressing "add" opened the dialog of the real button');
  await frame.locator('[data-permission="accountants.add"].perm-held').first().waitFor({ timeout: 8000 }).catch(() => fail('person page: the pressed part did not get the full line'));

  // The bar gives the open place, with the permissions it needs.
  await frame.locator('[data-permission="screen.audit"].perm-place > *').first().click();
  await page.locator('.perm-sample-bar-name', { hasText: PERMISSIONS.find((row) => row.key === 'screen.audit')!.nameHe }).waitFor({ timeout: 8000 });
  if ((await frame.locator('html.sample-place-off').count()) !== 1) fail('person page: the screen of a tab that is not held is not grey');
  await page.locator('.perm-sample-bar button').click();
  await page.waitForTimeout(400);
  if (!sameSet(saves.at(-1)?.permissions, ['screen.accountants', 'accountants.add', 'screen.audit'])) fail(`person page: the bar saved ${JSON.stringify(saves.at(-1))}`);
  if ((await frame.locator('html.sample-place-off').count()) !== 0) fail('person page: the screen stayed grey after its tab was given');

  // Taking a screen that other permissions need asks first, and changes nothing until the yes.
  await frame.locator('[data-permission="screen.accountants"].perm-place > *').first().click();
  await page.locator('.perm-sample-bar-name', { hasText: PERMISSIONS.find((row) => row.key === 'screen.accountants')!.nameHe }).waitFor({ timeout: 8000 });
  const before = saves.length;
  await page.locator('.perm-sample-bar button').click();
  await page.locator('.modal').waitFor({ timeout: 8000 }).catch(() => fail('person page: taking a screen that another permission needs did not ask first'));
  if (saves.length !== before) fail('person page: a change was saved before the yes in the dialog');
  await page.waitForTimeout(400);
  if (shots) await page.screenshot({ path: join(shots, 'person-page-dialog.png') });
  await page.locator('.modal .btn-danger, .modal .btn-primary').last().click();
  await page.waitForTimeout(400);
  if (!sameSet(saves.at(-1)?.permissions, ['screen.audit'])) fail(`person page: after the yes the save was ${JSON.stringify(saves.at(-1))}`);
  if (shots) await page.screenshot({ path: join(shots, 'person-page.png'), fullPage: true });

  // An access level button sets every permission at once, and the sample shows the new set after its dialog.
  await page.locator('.admin-main').evaluate((el) => el.scrollTo(0, 0));
  await page.locator('.person-level button').first().click();
  await page.locator('.modal .btn-danger, .modal .btn-primary').last().click();
  await page.waitForTimeout(400);
  if (!sameSet(saves.at(-1)?.permissions, [])) fail(`person page: the "no permissions" button saved ${JSON.stringify(saves.at(-1))}`);
  await frame.locator('[data-permission="screen.audit"].perm-off').first().waitFor({ timeout: 8000 }).catch(() => fail('person page: the sample did not follow the access level button'));
  await page.close();

  console.log('person page: the page of a full admin');
  const full = await openPersonPage(browser, origin, 'full', [], 'full');
  const fullFrame = full.page.frameLocator('iframe.perm-sample-frame');
  await fullFrame.locator('[data-permission="screen.accountants"].perm-held').first().waitFor({ timeout: 10000 });
  await fullFrame.locator('[data-permission="screen.accountants"].perm-place > *').first().click();
  await fullFrame.locator('[data-permission="accountants.add"].perm-held').first().waitFor({ timeout: 8000 }).catch(() => fail('person page: a part is not marked as held for a full admin'));
  if ((await fullFrame.locator('.perm-gate.perm-off').count()) > 0) fail('person page: the sample of a full admin shows a part as not held');
  await fullFrame.locator('[data-permission="accountants.add"] > *').first().click();
  await full.page.waitForTimeout(400);
  if (full.saves.length > 0) fail('person page: a press on the sample of a full admin was saved');
  if (!(await full.page.locator('.perm-sample-bar button').isDisabled())) fail('person page: the button of the bar is not locked on the page of a full admin');
  await full.page.close();

  console.log('person page: a viewer who may not change access');
  const locked = await openPersonPage(browser, origin, 'limited', ['screen.accountants']);
  const lockedFrame = locked.page.frameLocator('iframe.perm-sample-frame');
  await lockedFrame.locator('[data-permission="screen.accountants"].perm-held').first().waitFor({ timeout: 10000 });
  await lockedFrame.locator('[data-permission="screen.accountants"].perm-place > *').first().click();
  await lockedFrame.locator('[data-permission="accountants.add"] > *').first().click();
  await locked.page.waitForTimeout(400);
  if (locked.saves.length > 0) fail('person page: a press of a viewer who may not change access was saved');
  if (!(await locked.page.locator('.perm-sample-bar button').isDisabled())) fail('person page: the button of the bar is not locked for a viewer who may not change access');
  await locked.page.close();
}

async function main(): Promise<void> {
  if (!flag('--no-build')) {
    console.log('building the web app');
    const built = spawnSync('npm', ['run', 'build', '--prefix', 'web'], { cwd: ROOT, stdio: 'inherit', shell: true });
    if (built.status !== 0) process.exit(built.status ?? 1);
  }
  if (!existsSync(join(DIST, 'index.html'))) throw new Error('web/dist has no built app: run without --no-build');

  const server = await serve();
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const browser = await chromium.launch();
  try {
    await walkSample(browser, origin);
    if (!only) await checkPersonPage(browser, origin);
  } finally {
    await browser.close();
    server.close();
  }

  if (failures.length > 0) {
    console.log(`\n${failures.length} problem(s):`);
    for (const text of failures) console.log(`- ${text}`);
    process.exit(1);
  }
  console.log(`\nThe sample shows every one of its ${Object.keys(DRAWN_PERMISSIONS).length} drawn permissions, and sent nothing to the server.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
