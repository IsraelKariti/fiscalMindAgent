import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DATA_PAGES, LIST_PATH } from '../src/api/analysisData/index.js';
import { ID_FILTERS, MAX_LIMIT } from '../src/api/analysisData/paging.js';
import { BAD_PARAMETER, TOO_SLOW } from '../src/api/analysisDataAdmin.js';
import { NO_PERMISSION_ERROR } from '../src/api/permissions/access.js';

// The skill a person gives to his own AI assistant so it can read the data
// pages for analysis (openspec `analysis-data`, "A skill teaches an AI
// assistant to read the data pages"). It is a folder in the open Agent Skills
// format (agentskills.io): one SKILL.md with a name and a description. This
// test keeps it in step with the routes, and keeps keys and columns out of it.

const FOLDER = 'fiscalmind-analysis-data';
const folderUrl = new URL(`../skills/${FOLDER}/`, import.meta.url);
const text = readFileSync(new URL('SKILL.md', folderUrl), 'utf8').replace(/\r\n/g, '\n');
const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(text);
const field = (name: string): string | undefined => new RegExp(`^${name}: (.*)$`, 'm').exec(frontmatter?.[1] ?? '')?.[1]?.trim();
const body = frontmatter ? text.slice(frontmatter[0].length) : text;

describe('the skill of the data pages for analysis', () => {
  it('is one instructions file in its folder, with no script', () => {
    assert.deepEqual(readdirSync(folderUrl), ['SKILL.md']);
    assert.ok(frontmatter, 'SKILL.md starts with a YAML frontmatter between two --- lines');
  });

  it('has a name of the format, equal to the name of its folder', () => {
    const name = field('name');
    assert.equal(name, FOLDER);
    assert.match(name!, /^[a-z0-9]+(-[a-z0-9]+)*$/, 'lowercase letters, digits and single hyphens, not at an end');
    assert.ok(name!.length >= 1 && name!.length <= 64);
  });

  it('has a description of 1 to 1,024 characters that says what it does and when to use it', () => {
    const description = field('description');
    assert.ok(description && description.length >= 1 && description.length <= 1024, `${description?.length} characters`);
    assert.match(description!, /Use when/);
    const compatibility = field('compatibility');
    assert.ok(compatibility === undefined || (compatibility.length >= 1 && compatibility.length <= 500));
    // Only fields of the open format: a field of one product would not be read by the others.
    const fields = [...(frontmatter?.[1] ?? '').matchAll(/^([a-z_-]+):/gm)].map((m) => m[1]!);
    for (const name of fields) assert.ok(['name', 'description', 'license', 'compatibility', 'metadata', 'allowed-tools'].includes(name), name);
  });

  it('stays short: under 500 lines', () => {
    assert.ok(text.split('\n').length < 500);
  });

  it('names the address of the list, and it is a route of router.ts', () => {
    const router = readFileSync(new URL('../src/api/router.ts', import.meta.url), 'utf8');
    assert.ok(router.includes(`apiRouter.get('${LIST_PATH}', wrap(requireAnyAdmin), adminListAnalysisData);`), 'the list route');
    assert.ok(body.includes(`https://agent.fiscalmind.app/api${LIST_PATH}\n`), 'the skill names the address of the list');
  });

  it('names no data page and no column: the list is their only source, so the skill never goes out of date', () => {
    const addresses = [...body.matchAll(/\/api\/admin\/analysis-data\/([A-Za-z-]+)/g)].map((m) => m[1]!);
    assert.deepEqual([...new Set(addresses)], ['PAGE-NAME-FROM-THE-LIST']);
    for (const page of DATA_PAGES) assert.equal(new RegExp(`analysis-data/${page.name}\\b`).test(body), false, page.name);
    // The ids every page carries and the two marks of the clients page are named on purpose.
    const named = new Set<string>([...ID_FILTERS, 'isTest', 'deletedAt', 'timeColumn']);
    const columns = new Set(DATA_PAGES.flatMap((page) => page.columns.map((column) => column.name)).filter((name) => /[A-Z]/.test(name) && !named.has(name)));
    assert.ok(columns.size > 50);
    for (const column of columns) assert.equal(new RegExp(`\\b${column}\\b`).test(body), false, `the skill names the column ${column}`);
  });

  it('names the filters, the paging and the refusals the routes really have', () => {
    for (const filter of [...ID_FILTERS, 'from', 'to', 'limit', 'after']) assert.ok(body.includes(`\`${filter}\``), filter);
    assert.ok(body.includes(String(MAX_LIMIT)), 'the maximum number of rows');
    for (const word of ['`next`', "credentials: 'include'", 'reply.next', 'reply.rows']) assert.ok(body.includes(word), word);
    for (const code of [NO_PERMISSION_ERROR.code, BAD_PARAMETER, TOO_SLOW]) assert.ok(body.includes(`\`${code}\``), code);
    const codes = [...body.matchAll(/code `([a-z_]+)`/g)].map((m) => m[1]!);
    assert.deepEqual([...new Set(codes)].sort(), [BAD_PARAMETER, NO_PERMISSION_ERROR.code, TOO_SLOW].sort(), 'no code the routes do not send');
    for (const status of ['401', '403', '400', '503']) assert.ok(body.includes(`\`${status}\``), status);
  });

  it('tells the assistant to read only, to keep people as ids and to leave test clients out', () => {
    for (const rule of [/Read only/, /Never send a request that changes something/, /People are ids/, /Test clients and deleted clients/, /never ask for one/]) assert.match(body, rule);
  });

  it('holds nothing that looks like a key, a token, a password, an address of a person or an id of a row', () => {
    assert.equal(/sk-[A-Za-z0-9_-]{8,}/.test(text), false, 'an API key');
    assert.equal(/Bearer\s+\S+/i.test(text), false, 'a bearer token');
    assert.equal(/(password|secret|token|api[_-]?key|cookie)\s*[:=]\s*\S+/i.test(text), false, 'a credential');
    // Addresses and paths of the site are long on purpose: they are taken out before the check.
    const noAddresses = text.replace(/https?:\/\/\S+/g, '').replace(/\/api\/[A-Za-z/-]+/g, '');
    assert.equal(/[A-Za-z0-9+/_=-]{40,}/.test(noAddresses), false, 'a long opaque value');
    assert.equal(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(text), false, 'an email address');
    assert.equal(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(text), false, 'an id of a row');
    assert.equal(/[\u0590-\u05FF]/.test(text), false, 'the instructions are English');
  });
});
