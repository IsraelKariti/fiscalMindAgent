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
 * Flags: `--no-build` uses the files already built; `--shots <folder>` saves a
 * picture of every address; `--group <name>` opens only the permissions of
 * one group of screens (a file of web/src/sample/drawn/) and skips part 2;
 * `--dist <folder>` builds the web app into that folder and serves it from
 * there, so two walks can run at the same time; `--page-only` skips part 1.
 *
 * The file is in tests/, not in scripts/: the server image builds scripts/
 * (`tsc -p .` in the Dockerfile) without the web folder, and this file imports
 * from it. In scripts/ it broke the image build, and so every deploy.
 */
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Locator, type Page } from 'playwright';
import { PERMISSION_SECTIONS, PERMISSIONS, PRESET_SEES_EVERYTHING } from '../src/api/permissions/catalog.js';
import { DRAWN_GROUPS, DRAWN_PERMISSIONS } from '../web/src/sample/drawnPermissions.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const SAMPLE_PATH = '/permission-sample';

const args = process.argv.slice(2);
const flag = (name: string): boolean => args.includes(name);
const option = (name: string): string | null => {
  const at = args.indexOf(name);
  return at >= 0 ? (args[at + 1] ?? null) : null;
};
const shots = option('--shots');
const group = option('--group');
const ownDist = option('--dist');
const DIST = ownDist ? resolve(ownDist) : join(ROOT, 'web', 'dist');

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
  const listed = group ? DRAWN_GROUPS[group] : DRAWN_PERMISSIONS;
  if (!listed) throw new Error(`no group "${group}": the groups are ${Object.keys(DRAWN_GROUPS).join(', ')}`);
  for (const [key, drawn] of Object.entries(listed)) {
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
      for (const place of visit.open) {
        const tab = page.locator(`[data-permission="${place}"].perm-place > *`).first();
        // The screen loads first; then a tab that has no room on the line is in the list behind the arrow.
        await page.locator('.tab-line, .client-tabs').first().waitFor({ timeout: 8000 });
        await page.waitForTimeout(300);
        if ((await tab.count()) === 0 && (await page.locator('.tab-more-btn').count()) > 0) await page.locator('.tab-line > .tab-more-wrap > .tab-more-btn').click({ timeout: 4000 });
        await tab.click({ timeout: 8000 });
      }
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

/**
 * Presses an element of the frame after bringing it to the middle of the window.
 * The frame is taller than the window, so its element can be outside the view.
 */
async function press(target: Locator): Promise<void> {
  await target.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await target.click();
}

async function checkPersonPage(browser: Browser, origin: string): Promise<void> {
  console.log('person page: a full admin changes the access of a limited admin');
  const { page, saves } = await openPersonPage(browser, origin, 'full', ['screen.accountants']);
  const frame = page.frameLocator('iframe.perm-sample-frame');
  const sameSet = (got: string[] | undefined, want: string[]) => got !== undefined && got.length === want.length && want.every((key) => got.includes(key));

  // The held tab has the full line, a tab that is not held the broken one.
  await frame.locator('[data-permission="screen.accountants"].perm-held').first().waitFor({ timeout: 10000 });
  await frame.locator('[data-permission="screen.audit"].perm-off').first().waitFor({ timeout: 10000 });

  // After the two tabs of the sample come two tabs of cards, in place of the sample: the analysis permissions (the
  // `data.*` rows, each a table read from the server), then the other permissions the sample does not draw.
  const undrawn = PERMISSIONS.filter((row) => !(row.key in DRAWN_PERMISSIONS));
  for (const key of Object.keys(DRAWN_PERMISSIONS)) if (key.startsWith('data.')) fail(`${key}: an analysis data permission is listed as drawn`);
  if ((await page.locator('.perm-sample-sides button').count()) !== 4) fail('person page: the sample card does not have four tabs (two of the sample, two of cards)');
  for (const group of ['data', 'other'] as const) {
    await page.locator(`.perm-sample-sides button[data-rows="${group}"]`).click();
    await page.locator(`.perm-sample-rows-${group}`).waitFor({ timeout: 8000 });
    if (await page.locator('iframe.perm-sample-frame').isVisible()) fail(`person page: the sample is still shown next to the cards of the tab "${group}"`);
    if (await page.locator('.perm-sample-bar').isVisible()) fail(`person page: the bar of the open tab is still shown next to the cards of the tab "${group}"`);
    if ((await page.locator('.person-section-top').count()) > 0) fail('person page: the permissions with no picture are still a box of their own');
    if ((await page.locator('.perm-sample-sides button[aria-selected="true"]').count()) !== 1) fail(`person page: with the tab "${group}" open, not exactly one tab is marked as open`);
    // The tab holds exactly the permissions of its group, in the order of the list.
    const wantNames = undrawn.filter((row) => (row.key.startsWith('data.') ? 'data' : 'other') === group).map((row) => row.nameHe);
    const boxNames = await page.locator('.perm-sample-rows .person-row-name').allTextContents();
    if (boxNames.length !== wantNames.length || wantNames.some((name, i) => boxNames[i] !== name)) fail(`person page: the tab "${group}" shows ${boxNames.length} cards, and ${wantNames.length} permissions belong to it`);
    // Every card says in plain words what it reveals or allows, and names the server addresses it opens.
    const rowCount = await page.locator('.perm-sample-rows .person-row').count();
    const explained = await page.locator('.perm-sample-rows .person-row:has(.person-row-note)').count();
    const withAddress = await page.locator('.perm-sample-rows .person-row:has(.person-row-addresses code)').count();
    if (explained !== rowCount) fail(`person page: ${rowCount - explained} cards of the tab "${group}" have no plain explanation`);
    if (withAddress !== rowCount) fail(`person page: ${rowCount - withAddress} cards of the tab "${group}" name no server address`);
    // The analysis tab holds only addresses of the data pages, and the other tab none of them.
    const addresses = await page.locator('.perm-sample-rows .person-row-addresses code').allTextContents();
    const ofData = addresses.filter((address) => address.includes('/api/admin/analysis-data/')).length;
    if (ofData !== (group === 'data' ? addresses.length : 0)) fail(`person page: the tab "${group}" mixes the addresses of the data pages with other addresses`);
    // The picture is of the tabs with the cards: the tab can be longer than one screen.
    if (shots) await page.locator('.perm-sample-book').screenshot({ path: join(shots, `person-page-rows-${group}.png`) });
  }
  // Back to the sample: it is where it was, on the accountants tab.
  await page.locator('.perm-sample-sides button').first().click();
  await page.locator('iframe.perm-sample-frame').waitFor({ state: 'visible', timeout: 8000 });

  // The bar is above the frame, and the frame shows no scroll bar of its own.
  await press(frame.locator('[data-permission="screen.accountants"].perm-place > *').first());
  await page.locator('.perm-sample-bar-name', { hasText: PERMISSIONS.find((row) => row.key === 'screen.accountants')!.nameHe }).waitFor({ timeout: 8000 });
  // The line under the bar names the tab while the pointer is on it, and nothing after the pointer left the sample.
  await frame.locator('[data-permission="screen.accountants"].perm-place > *').first().hover();
  await page.locator('.perm-sample-line strong').waitFor({ timeout: 8000 });
  await page.locator('.perm-sample-sides').hover();
  await page.locator('.perm-sample-line strong').waitFor({ state: 'detached', timeout: 8000 }).catch(() => fail('person page: the line still names a permission after the pointer left the sample'));
  // At the top of the page the strip (the bar and the line) is above the sample. It is one thin row, and the bar holds no sentence.
  await page.locator('.admin-main').evaluate((el) => el.scrollTo(0, 0));
  const barBottom = await page.locator('.perm-sample-bar').evaluate((el) => el.getBoundingClientRect().bottom);
  const frameTop = await page.locator('iframe.perm-sample-frame').evaluate((el) => el.getBoundingClientRect().top);
  if (barBottom > frameTop) fail('person page: the bar is not above the sample');
  const stripHeight = await page.locator('.perm-sample-top').evaluate((el) => el.getBoundingClientRect().height);
  if (stripHeight > 64) fail(`person page: the strip of the bar and the line is ${Math.round(stripHeight)}px high, more than one thin row`);
  // The bar holds one switch: no state label next to an action button.
  if ((await page.locator('.perm-sample-bar [role="switch"]').count()) !== 1) fail('person page: the bar does not hold exactly one switch');
  if ((await page.locator('.perm-sample-bar .badge').count()) > 0) fail('person page: the bar still holds a state label next to its control');
  if ((await page.locator('.perm-sample-bar [role="switch"]').getAttribute('aria-checked')) !== 'true') fail('person page: the switch of the bar is not on for a tab the person holds');
  const barText = (await page.locator('.perm-sample-bar').innerText()).trim();
  if (barText.includes(PERMISSIONS.find((row) => row.key === 'screen.accountants')!.doesHe)) fail('person page: the bar still holds the sentence of the permission');
  // Lower down the page the strip stays at the top of the screen, in view.
  await page.locator('.admin-main').evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await page.waitForTimeout(300);
  const topOf = (selector: string) => page.locator(selector).evaluate((el) => el.getBoundingClientRect().top);
  const mainTop = await topOf('.admin-main');
  const stuck = { stripTop: (await topOf('.perm-sample-top')) - mainTop, frameTop: (await topOf('iframe.perm-sample-frame')) - mainTop };
  if (stuck.frameTop < 0 && Math.abs(stuck.stripTop) > 2) fail(`person page: the strip of the bar did not stay at the top of the screen (it is at ${Math.round(stuck.stripTop)}px)`);
  if (stuck.frameTop >= 0) fail('person page: the check could not scroll below the top of the sample');
  if (shots) await page.screenshot({ path: join(shots, 'person-page-stuck.png') });
  await page.locator('.admin-main').evaluate((el) => el.scrollTo(0, 500));
  await page.waitForTimeout(500);
  const scrolls = await frame.locator('html').evaluate((el) => el.scrollHeight > el.clientHeight + 1);
  if (scrolls) fail('person page: the sample is longer than its frame, so it would scroll inside');

  // A press on a part gives nothing: it only picks the part for the bar, and nothing of the real control runs.
  const savesBeforePress = saves.length;
  await press(frame.locator('[data-permission="accountants.add"] > *').first());
  await page.locator('.perm-sample-bar-name', { hasText: PERMISSIONS.find((row) => row.key === 'accountants.add')!.nameHe }).waitFor({ timeout: 8000 }).catch(() => fail('person page: the bar does not name the part that was pressed'));
  await page.waitForTimeout(400);
  if (saves.length !== savesBeforePress) fail(`person page: a press on a part of the sample changed access: ${JSON.stringify(saves.at(-1))}`);
  if ((await frame.locator('.modal').count()) > 0) fail('person page: pressing "add" opened the dialog of the real button');
  await frame.locator('[data-permission="accountants.add"].perm-picked.perm-off').first().waitFor({ timeout: 8000 }).catch(() => fail('person page: the pressed part is not marked as chosen, or it was given'));
  // Only the button of the bar gives it.
  await page.locator('.perm-sample-bar button').click();
  await page.waitForTimeout(400);
  if (!sameSet(saves.at(-1)?.permissions, ['screen.accountants', 'accountants.add'])) fail(`person page: the bar button on "add" saved ${JSON.stringify(saves.at(-1))}`);
  await frame.locator('[data-permission="accountants.add"].perm-held').first().waitFor({ timeout: 8000 }).catch(() => fail('person page: the part did not get the full line after the bar button'));

  // The case the owner met: a press on the route switch of a site, on a tab the person does not hold, gives neither the switch nor the tab.
  // The bar says before the press of its button that the tab goes on with it.
  await press(frame.locator('[data-permission="screen.site_access"].perm-place > *').first());
  await page.locator('.perm-sample-bar-name', { hasText: PERMISSIONS.find((row) => row.key === 'screen.site_access')!.nameHe }).waitFor({ timeout: 8000 });
  const savesBeforeRoute = saves.length;
  await press(frame.locator('[data-permission="site_access.route"] > *').first());
  await page.locator('.perm-sample-bar-name', { hasText: PERMISSIONS.find((row) => row.key === 'site_access.route')!.nameHe }).waitFor({ timeout: 8000 }).catch(() => fail('person page: the bar does not name the route switch that was pressed'));
  await page.waitForTimeout(400);
  if (saves.length !== savesBeforeRoute) fail(`person page: a press on the route switch changed access: ${JSON.stringify(saves.at(-1))}`);
  if ((await frame.locator('[data-permission="screen.site_access"].perm-held').count()) > 0) fail('person page: a press on the route switch gave the site access tab');
  if (!(await page.locator('.perm-sample-bar-with').isVisible())) fail('person page: the bar does not say that the tab goes on with the route switch');
  // The chosen switch has the green line also on this grey screen (a grey filter would hide the color).
  // The function is given as text: this script is type-checked without the browser's own types.
  const underGrey: boolean = await frame
    .locator('[data-permission="site_access.route"].perm-picked > *')
    .first()
    .evaluate(`(el) => { for (let node = el; node; node = node.parentElement) if (getComputedStyle(node).filter.includes('saturate(0)')) return true; return false; }`);
  if (underGrey) fail('person page: the chosen part is under a grey filter, so its green line does not show');
  if (shots) {
    await frame.locator('[data-permission="site_access.route"].perm-picked > *').first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(shots, 'person-page-picked.png') });
  }

  // The bar gives the open place, with the permissions it needs.
  await press(frame.locator('[data-permission="screen.audit"].perm-place > *').first());
  await page.locator('.perm-sample-bar-name', { hasText: PERMISSIONS.find((row) => row.key === 'screen.audit')!.nameHe }).waitFor({ timeout: 8000 });
  if ((await frame.locator('html.sample-place-off').count()) !== 1) fail('person page: the screen of a tab that is not held is not grey');
  await page.locator('.perm-sample-bar button').click();
  await page.waitForTimeout(400);
  if (!sameSet(saves.at(-1)?.permissions, ['screen.accountants', 'accountants.add', 'screen.audit'])) fail(`person page: the bar saved ${JSON.stringify(saves.at(-1))}`);
  if ((await frame.locator('html.sample-place-off').count()) !== 0) fail('person page: the screen stayed grey after its tab was given');

  // Taking a screen that other permissions need asks first, and changes nothing until the yes.
  await press(frame.locator('[data-permission="screen.accountants"].perm-place > *').first());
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
  await press(fullFrame.locator('[data-permission="screen.accountants"].perm-place > *').first());
  await fullFrame.locator('[data-permission="accountants.add"].perm-held').first().waitFor({ timeout: 8000 }).catch(() => fail('person page: a part is not marked as held for a full admin'));
  if ((await fullFrame.locator('.perm-gate.perm-off').count()) > 0) fail('person page: the sample of a full admin shows a part as not held');
  await press(fullFrame.locator('[data-permission="accountants.add"] > *').first());
  await full.page.waitForTimeout(400);
  if (full.saves.length > 0) fail('person page: a press on the sample of a full admin was saved');
  if (!(await full.page.locator('.perm-sample-bar button').isDisabled())) fail('person page: the button of the bar is not locked on the page of a full admin');
  await full.page.close();

  console.log('person page: a viewer who may not change access');
  const locked = await openPersonPage(browser, origin, 'limited', ['screen.accountants']);
  const lockedFrame = locked.page.frameLocator('iframe.perm-sample-frame');
  await lockedFrame.locator('[data-permission="screen.accountants"].perm-held').first().waitFor({ timeout: 10000 });
  await press(lockedFrame.locator('[data-permission="screen.accountants"].perm-place > *').first());
  await press(lockedFrame.locator('[data-permission="accountants.add"] > *').first());
  await locked.page.waitForTimeout(400);
  if (locked.saves.length > 0) fail('person page: a press of a viewer who may not change access was saved');
  if (!(await locked.page.locator('.perm-sample-bar button').isDisabled())) fail('person page: the button of the bar is not locked for a viewer who may not change access');
  await locked.page.close();

  console.log('person page: the account of an accountant');
  const account = await openPersonPage(browser, origin, 'full', []);
  const accountFrame = account.page.frameLocator('iframe.perm-sample-frame');
  const nameOf = (key: string) => PERMISSIONS.find((row) => row.key === key)!.nameHe;
  const barNames = (key: string) => account.page.locator('.perm-sample-bar-name', { hasText: nameOf(key) }).waitFor({ timeout: 10000 });
  // The switch above the sample opens the account, and the bar names the open tab of the client.
  await account.page.locator('.perm-sample-sides button').nth(1).click();
  await accountFrame.locator('[data-permission="see.clients"]').first().waitFor({ timeout: 10000 }).catch(() => fail('person page: the switch did not open the account of an accountant'));
  await barNames('see.conversation').catch(() => fail('person page: the bar does not name the open tab of the client'));
  // Giving the conversation gives the permissions it needs, in one save, and all are marked.
  await account.page.locator('.perm-sample-bar button').click();
  await account.page.waitForTimeout(400);
  if (account.saves.length !== 1 || !sameSet(account.saves[0]?.permissions, ['see.conversation', 'see.clients', 'view_as.start', 'screen.accountants']))
    fail(`person page: giving the conversation saved ${JSON.stringify(account.saves)}`);
  for (const key of ['see.conversation', 'see.clients'])
    await accountFrame.locator(`[data-permission="${key}"].perm-held`).first().waitFor({ timeout: 8000 }).catch(() => fail(`person page: ${key} is not marked as held in the account`));
  // A press on "pause" gives nothing and pauses nothing; the button of the bar then gives it.
  const accountSaves = account.saves.length;
  await press(accountFrame.locator('[data-permission="ws.conversation.pause"] > *').first());
  await barNames('ws.conversation.pause').catch(() => fail('person page: the bar does not name the "pause" button that was pressed'));
  await account.page.waitForTimeout(400);
  if (account.saves.length !== accountSaves) fail(`person page: a press on "pause" changed access: ${JSON.stringify(account.saves.at(-1))}`);
  await account.page.locator('.perm-sample-bar button').click();
  await account.page.waitForTimeout(400);
  if (!sameSet(account.saves.at(-1)?.permissions, ['see.conversation', 'see.clients', 'view_as.start', 'screen.accountants', 'ws.conversation.pause']))
    fail(`person page: the bar button on "pause" saved ${JSON.stringify(account.saves.at(-1))}`);
  if ((await accountFrame.locator('.modal').count()) > 0) fail('person page: pressing "pause" opened a dialog of the real button');
  // The bar follows the tab that is opened, also a settings tab.
  await press(accountFrame.locator('[data-permission="see.client_details"].perm-place > *').first());
  await barNames('see.client_details').catch(() => fail('person page: the bar did not follow the client tab that was opened'));
  if ((await accountFrame.locator('html.sample-place-off').count()) !== 1) fail('person page: the screen of a client tab that is not held is not grey');
  // The cards of a tab fade in: the picture waits for them.
  await accountFrame.locator('.client-header, .card').first().waitFor({ timeout: 8000 }).catch(() => fail('person page: the client details tab of the account side shows nothing'));
  await account.page.waitForTimeout(600);
  if (shots) await account.page.screenshot({ path: join(shots, 'person-page-account.png'), fullPage: true });
  // Back to the admin dashboard.
  await account.page.locator('.perm-sample-sides button').first().click();
  await barNames('screen.overview').catch(() => fail('person page: the switch did not go back to the admin dashboard'));
  await account.page.close();
}

/**
 * The dashboards on the page of a person (openspec `admin-dashboards`): the tab
 * and the copy control above the cards are each a part the admin can press, and
 * the action goes on with its tab. The two controls above a dashboard the
 * person created (the change request, the delete button) are parts of the same
 * action; the dashboard of another creator shows neither.
 */
async function checkDashboardsOnPersonPage(browser: Browser, origin: string): Promise<void> {
  console.log('person page: the dashboards');
  const { page, saves } = await openPersonPage(browser, origin, 'full', []);
  const frame = page.frameLocator('iframe.perm-sample-frame');
  const nameOf = (key: string) => PERMISSIONS.find((row) => row.key === key)!.nameHe;
  const barNames = (key: string) =>
    page
      .locator('.perm-sample-bar-name', { hasText: nameOf(key) })
      .waitFor({ timeout: 8000 })
      .catch(() => fail(`person page: the bar does not name ${key} after the press`));
  const sameSet = (got: string[] | undefined, want: string[]) => got !== undefined && got.length === want.length && want.every((key) => got.includes(key));

  // The tab is a place: a press opens it, and the bar names its permission.
  await press(frame.locator('[data-permission="screen.dashboards"] > *').first());
  await barNames('screen.dashboards');
  await frame.locator('.dashboard-card').first().waitFor({ timeout: 8000 }).catch(() => fail('person page: the dashboards tab of the sample shows no card'));
  if ((await frame.locator('.dashboard-card').count()) !== 3) fail('person page: the dashboards tab of the sample does not show its three fictional dashboards');

  // The copy control of a new dashboard: the bar gives it together with the tab.
  await press(frame.locator('[data-permission="dashboards.create"] > *').first());
  await barNames('dashboards.create');
  if (saves.length > 0) fail(`person page: a press on the copy control of the dashboards changed access: ${JSON.stringify(saves.at(-1))}`);
  await page.locator('.perm-sample-bar button').click();
  await page.waitForTimeout(400);
  if (!sameSet(saves.at(-1)?.permissions, ['screen.dashboards', 'dashboards.create'])) fail(`person page: the bar button on "create a dashboard" saved ${JSON.stringify(saves.at(-1))}`);

  // A card opens the fictional dashboard. It is a dashboard the person created, so its two controls are drawn: the change
  // request and the delete button. Both are parts of the one permission that creates dashboards.
  const tab = frame.locator('[data-permission="screen.dashboards"] > *').first();
  const openCard = async (index: number, what: string): Promise<void> => {
    await frame.locator('.dashboard-card').nth(index).waitFor({ timeout: 8000 }).catch(() => fail(`person page: the cards are not shown before ${what} is opened`));
    await press(frame.locator('.dashboard-card').nth(index));
    await frame.locator('iframe.dashboard-frame').waitFor({ timeout: 8000 }).catch(() => fail(`person page: the card of ${what} does not open its dashboard`));
  };
  await openCard(0, 'the dashboard of the person');
  if ((await frame.locator('iframe.dashboard-frame').getAttribute('src')) !== null) fail('person page: the frame of the fictional dashboard asks the server for a page');
  if ((await frame.locator('[data-permission="dashboards.edit"], [data-permission="dashboards.delete"]').count()) > 0) fail('person page: the sample still draws a dashboard permission that is gone');
  const controls = frame.locator('.dashboard-actions [data-permission="dashboards.create"] > *');
  if ((await controls.count()) !== 2) fail(`person page: the fictional dashboard of the person shows ${await controls.count()} controls of "create dashboards", not the change request and the delete button`);

  // The bar still names "create dashboards" from the press above. The tab moves it away, so the next press shows that the
  // delete button names the permission by itself. A press deletes nothing.
  await press(tab);
  await barNames('screen.dashboards');
  await openCard(0, 'the dashboard of the person');
  await press(frame.locator('.dashboard-actions .btn-danger').first());
  await barNames('dashboards.create');
  if ((await frame.locator('.modal').count()) > 0) fail('person page: pressing "delete" in the sample opened the dialog of the real button');
  if (saves.length !== 1) fail(`person page: a press on a control of a dashboard changed access: ${JSON.stringify(saves.at(-1))}`);

  // The dashboard of another fictional creator: shown, with no control that changes it.
  await press(tab);
  await barNames('screen.dashboards');
  await openCard(1, 'the dashboard of another creator');
  if ((await frame.locator('.dashboard-actions').count()) > 0) fail('person page: the dashboard of another fictional creator shows a control that changes it');
  await press(tab);
  await openCard(0, 'the dashboard of the person');
  if (shots) await page.screenshot({ path: join(shots, 'person-page-dashboards.png'), fullPage: true });
  await page.close();
}

async function main(): Promise<void> {
  if (!flag('--no-build')) {
    console.log('building the web app');
    // Into its own folder the build skips the type check of the whole web app: another walk may be changing other files.
    const built = ownDist
      ? spawnSync('npx', ['vite', 'build', '--outDir', `"${DIST}"`, '--emptyOutDir', '--logLevel', 'warn'], { cwd: join(ROOT, 'web'), stdio: 'inherit', shell: true })
      : spawnSync('npm', ['run', 'build', '--prefix', 'web'], { cwd: ROOT, stdio: 'inherit', shell: true });
    if (built.status !== 0) process.exit(built.status ?? 1);
  }
  if (!existsSync(join(DIST, 'index.html'))) throw new Error('web/dist has no built app: run without --no-build');

  const server = await serve();
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const browser = await chromium.launch();
  try {
    if (!flag('--page-only')) await walkSample(browser, origin);
    if (!group) await checkPersonPage(browser, origin);
    if (!group) await checkDashboardsOnPersonPage(browser, origin);
  } catch (error) {
    // A step that never came: with --shots, a picture of every open page says where it stopped.
    if (shots) {
      let n = 0;
      for (const context of browser.contexts()) for (const open of context.pages()) await open.screenshot({ path: join(shots, `stopped-${(n += 1)}.png`), fullPage: true }).catch(() => {});
    }
    fail(`the walk stopped: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`);
  } finally {
    await browser.close();
    server.close();
  }

  if (failures.length > 0) {
    console.log(`\n${failures.length} problem(s):`);
    for (const text of failures) console.log(`- ${text}`);
    process.exit(1);
  }
  console.log(`\nThe sample shows every one of its ${Object.keys(group ? DRAWN_GROUPS[group]! : DRAWN_PERMISSIONS).length} drawn permissions${group ? ` of the group "${group}"` : ''}, and sent nothing to the server.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
