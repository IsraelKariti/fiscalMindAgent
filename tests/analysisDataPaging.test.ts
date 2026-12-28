import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DATA_PAGES, describePages, pathOf } from '../src/api/analysisData/index.js';
import { DEFAULT_LIMIT, MAX_LIMIT, decodeAfter, encodeAfter, readQuery } from '../src/api/analysisData/paging.js';
import { buildQuery, replyOf } from '../src/api/analysisData/query.js';
import { OTHER, rowOf, valueOf } from '../src/api/analysisData/values.js';
import { permissionRow } from '../src/api/permissions/catalog.js';

// The data pages for analysis (openspec `analysis-data`), without a database:
// the filters and the paging of a request, the values a reply lets through,
// the query built from a definition, and the route of every page. The rows
// themselves are checked against a real database in analysisDataDb.test.ts.

const ID = '11111111-2222-4333-8444-555555555555';
const page = DATA_PAGES.find((p) => p.name === 'messages')!;
const agents = DATA_PAGES.find((p) => p.name === 'agents')!;
const refused = (query: unknown, of = page): string => {
  const read = readQuery(query, of);
  assert.equal(read.ok, false, JSON.stringify(query));
  return read.ok ? '' : read.refusal.parameter;
};
const accepted = (query: unknown, of = page) => {
  const read = readQuery(query, of);
  assert.equal(read.ok, true, JSON.stringify(query));
  if (!read.ok) throw new Error('refused');
  return read.filters;
};

describe('the query of a data page', () => {
  it('takes no filter at all, with the default number of rows', () => {
    assert.deepEqual(accepted({}), { ids: {}, limit: DEFAULT_LIMIT });
    assert.equal(DEFAULT_LIMIT, 1000);
    assert.equal(MAX_LIMIT, 5000);
  });

  it('reads the three ids, the two dates and the number of rows', () => {
    const filters = accepted({ accountantId: ID, agentInstanceId: ID, clientId: ID, from: '2026-03-01T08:00:00Z', to: '2026-03-31T23:59:59+02:00', limit: '5000' });
    assert.deepEqual(filters.ids, { accountantId: ID, agentInstanceId: ID, clientId: ID });
    assert.equal(filters.from?.toISOString(), '2026-03-01T08:00:00.000Z');
    assert.equal(filters.until?.toISOString(), '2026-03-31T21:59:59.000Z');
    assert.equal(filters.before, undefined);
    assert.equal(filters.limit, 5000);
  });

  it('reads a day: `from` starts the day, `to` holds the whole day', () => {
    const filters = accepted({ from: '2026-03-01', to: '2026-03-31' });
    assert.equal(filters.from?.toISOString(), '2026-03-01T00:00:00.000Z');
    assert.equal(filters.before?.toISOString(), '2026-04-01T00:00:00.000Z');
    assert.equal(filters.until, undefined);
  });

  it('refuses a bad value and names the parameter', () => {
    assert.equal(refused({ from: 'yesterday' }), 'from');
    assert.equal(refused({ from: '5' }), 'from');
    assert.equal(refused({ to: '2026-13-45' }), 'to');
    assert.equal(refused({ to: '2026-03-01T08:00:00' }), 'to', 'a moment needs its time zone');
    assert.equal(refused({ clientId: 'abc' }), 'clientId');
    assert.equal(refused({ accountantId: [ID, ID] }), 'accountantId');
    assert.equal(refused({ limit: '0' }), 'limit');
    assert.equal(refused({ limit: 'many' }), 'limit');
    assert.equal(refused({ limit: '2.5' }), 'limit');
    assert.equal(refused({ after: 'not-a-value' }), 'after');
  });

  it('refuses more rows than the maximum, and the answer names the limit', () => {
    const read = readQuery({ limit: '50000' }, page);
    assert.equal(read.ok, false);
    if (!read.ok) {
      assert.equal(read.refusal.parameter, 'limit');
      assert.match(read.refusal.error, /5000/);
    }
    assert.equal(refused({ limit: String(MAX_LIMIT + 1) }), 'limit');
  });

  it('refuses a parameter it does not know: nothing is ignored', () => {
    assert.equal(refused({ purpose: 'planner' }), 'purpose');
    assert.equal(refused({ before: '2026-03-01' }), 'before');
  });

  it('refuses a filter the page cannot apply', () => {
    const read = readQuery({ clientId: ID }, agents);
    assert.equal(read.ok, false);
    if (!read.ok) {
      assert.equal(read.refusal.parameter, 'clientId');
      assert.match(read.refusal.error, /agents/);
    }
    assert.deepEqual(accepted({ accountantId: ID }, agents).ids, { accountantId: ID });
  });
});

describe('the value that continues a reading', () => {
  it('comes back as it was sent', () => {
    for (const after of [
      { time: '2026-03-01T08:00:00.123456Z', tie: ID },
      { time: '2026-12-31T23:59:59.999999Z', tie: `${ID}:000017` },
    ]) {
      assert.deepEqual(decodeAfter(encodeAfter(after)), after);
      assert.deepEqual(accepted({ after: encodeAfter(after) }).after, after);
    }
  });

  it('is refused when it was changed or made by hand', () => {
    const make = (value: unknown): string => Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
    assert.equal(decodeAfter(make(['2026-03-01T08:00:00Z', ID])), null, 'no microseconds');
    assert.equal(decodeAfter(make(['2026-03-01T08:00:00.123456Z', "x'; DROP TABLE clients; --"])), null);
    assert.equal(decodeAfter(make(['2026-03-01T08:00:00.123456Z'])), null);
    assert.equal(decodeAfter(make({ time: '2026-03-01T08:00:00.123456Z', tie: ID })), null);
    assert.equal(decodeAfter('%%%'), null);
  });
});

describe('the values of a reply', () => {
  it('lets an id through only when it is a uuid', () => {
    assert.equal(valueOf('id', ID), ID);
    assert.equal(valueOf('id', 'dana@example.com'), null);
    assert.equal(valueOf('id', null), null);
  });

  it('lets a code through, and turns a text that is not a code into `other`', () => {
    for (const code of ['planner', 'claude-opus-4-7', 'application/pdf', 'document.verified', 'status_429', 'gpt-5.1']) assert.equal(valueOf('code', code), code);
    for (const text of ['Dana Levi', 'the site said: no such user', 'דנה', '', 'a'.repeat(101), 42, { a: 1 }]) assert.equal(valueOf('code', text), OTHER);
    assert.equal(valueOf('code', null), null);
    assert.deepEqual(valueOf('code_list', ['pension_annual', 'Dana Levi']), ['pension_annual', OTHER]);
    assert.equal(valueOf('code_list', 'pension_annual'), null);
  });

  it('reads a date, a day, a number and a yes or no, and nothing else', () => {
    assert.equal(valueOf('date', new Date('2026-03-01T08:00:00.000Z')), '2026-03-01T08:00:00.000Z');
    assert.equal(valueOf('date', '2026-03-01T10:00:00+02:00'), '2026-03-01T08:00:00.000Z');
    assert.equal(valueOf('date', '2026-03-01'), '2026-03-01');
    assert.equal(valueOf('date', 'call me on Sunday'), null);
    assert.equal(valueOf('date', '2026-02-31T'), null);
    assert.equal(valueOf('number', '12345678901'), 12345678901);
    assert.equal(valueOf('number', 'twelve'), null);
    assert.equal(valueOf('money', 0.25), 0.25);
    assert.equal(valueOf('yes_no', 'true'), true);
    assert.equal(valueOf('yes_no', false), false);
    assert.equal(valueOf('yes_no', 'yes'), null);
  });

  it('builds a row from the declared columns only, in their order', () => {
    const columns = page.columns.slice(0, 3);
    const row = rowOf(columns, { accountantId: ID, clientId: ID, id: ID, body: 'a secret text', _after_tie: ID });
    assert.deepEqual(Object.keys(row), columns.map((c) => c.name));
    assert.equal(JSON.stringify(row).includes('secret'), false);
  });
});

describe('the definitions of the data pages', () => {
  it('are the eight pages of the spec, each opened by an analysis data permission', () => {
    assert.deepEqual(
      DATA_PAGES.map((p) => [p.name, p.permission]),
      [
        ['llm-calls', 'data.usage'],
        ['agents', 'data.clients'],
        ['clients', 'data.clients'],
        ['messages', 'data.clients'],
        ['documents', 'data.documents'],
        ['document-events', 'data.documents'],
        ['files', 'data.documents'],
        ['website-downloads', 'data.downloads'],
      ],
    );
    for (const p of DATA_PAGES) assert.equal(permissionRow(p.permission)?.group, 'data', p.name);
  });

  it('name every column once, with an English line, and never select a whole row', () => {
    for (const p of DATA_PAGES) {
      const names = p.columns.map((c) => c.name);
      assert.equal(new Set(names).size, names.length, p.name);
      assert.ok(names.includes(p.timeColumn), `${p.name}: ${p.timeColumn}`);
      for (const c of p.columns) {
        assert.match(c.name, /^[a-z][A-Za-z0-9]*$/, `${p.name}.${c.name}`);
        assert.ok(c.meaning.trim().length >= 10 && /^[\x20-\x7E]+$/.test(c.meaning), `${p.name}.${c.name}: an English line`);
        assert.equal(/\*/.test(c.sql.replace(/\* interval/g, '')), false, `${p.name}.${c.name}: no star`);
      }
      assert.ok(p.rowIs.trim().length >= 10 && /^[\x20-\x7E]+$/.test(p.rowIs), p.name);
      assert.equal(/SELECT\s+\*|\.\*/i.test(p.from), false, p.name);
    }
  });

  it('carry the ids of the client, the agent and the accountant on every page about a client', () => {
    for (const p of DATA_PAGES.filter((d) => d.name !== 'agents')) {
      const names = p.columns.map((c) => c.name);
      const client = p.name === 'clients' ? 'id' : 'clientId';
      for (const name of [client, 'agentInstanceId', 'accountantId']) assert.ok(names.includes(name), `${p.name}: ${name}`);
    }
  });

  it('describe themselves from the same definitions: the list holds the columns of the reply, in the same order', () => {
    const list = describePages(DATA_PAGES);
    assert.equal(list.pages.length, 8);
    for (const p of DATA_PAGES) {
      const described = list.pages.find((d) => d.name === p.name)!;
      assert.equal(described.address, `/api/admin/analysis-data/${p.name}`);
      assert.deepEqual(described.columns.map((c) => c.name), replyOf(p, [], 10).columns);
      assert.equal(JSON.stringify(described).includes('FROM '), false, 'the list holds no SQL');
    }
    assert.deepEqual(list.pages.find((d) => d.name === 'agents')!.filters, ['accountantId', 'agentInstanceId']);
    assert.deepEqual(describePages([]).pages, []);
  });

  it('each have their own route, guarded by the permission of the definition', () => {
    const router = readFileSync(new URL('../src/api/router.ts', import.meta.url), 'utf8');
    for (const p of DATA_PAGES) {
      const route = `apiRouter.get('${pathOf(p)}', wrap(requirePermission('${p.permission}')), wrap(adminReadAnalysisData('${p.name}')));`;
      assert.ok(router.includes(route), `router.ts has no route: ${route}`);
    }
    const routes = [...router.matchAll(/apiRouter\.\w+\('\/admin\/analysis-data\/([a-z-]+)'/g)].map((m) => m[1]!);
    assert.deepEqual(routes.sort(), DATA_PAGES.map((p) => p.name).sort(), 'no route without a definition');
  });
});

describe('the query built from a definition', () => {
  it('orders by the date and then by the row, oldest first, with the number of rows as a value', () => {
    const { text, values } = buildQuery(page, { ids: {}, limit: 7 });
    assert.match(text, /ORDER BY m\.created_at ASC, m\.id ASC\nLIMIT \$1$/);
    assert.deepEqual(values, [7]);
    assert.equal(/WHERE/.test(text), false);
  });

  it('sends every filter as a value, never inside the text', () => {
    const after = { time: '2026-03-01T08:00:00.123456Z', tie: ID };
    const { text, values } = buildQuery(page, { ids: { clientId: ID, accountantId: ID }, from: new Date('2026-03-01'), before: new Date('2026-04-01'), limit: 3, after });
    assert.equal(text.includes(ID), false);
    assert.equal(text.includes('2026'), false);
    assert.equal(values.length, 7);
    assert.match(text, /\(m\.created_at, m\.id\) > \(\$\d::timestamptz, \$\d::uuid\)/);
  });

  it('gives `next` only for a full reply, and it holds the place of the last row', () => {
    const stored = [1, 2].map((n) => ({ id: ID, _after_time: `2026-03-0${n}T08:00:00.000000Z`, _after_tie: ID }));
    assert.equal(replyOf(page, stored, 3).next, null);
    assert.deepEqual(decodeAfter(replyOf(page, stored, 2).next!), { time: '2026-03-02T08:00:00.000000Z', tie: ID });
    assert.deepEqual(replyOf(page, [], 2), { page: 'messages', columns: page.columns.map((c) => c.name), rows: [], next: null });
  });
});
