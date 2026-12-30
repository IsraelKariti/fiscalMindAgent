import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_TITLE_LENGTH, readDashboardHead } from '../src/dashboards/readHead.js';

// The name and the description of a dashboard come from its own file (openspec
// `admin-dashboards`, "A dashboard is one HTML file stored as data").
const page = (head: string, body = '<p>x</p>'): string => `<!DOCTYPE html><html><head>${head}</head><body>${body}</body></html>`;

describe('the head of a dashboard file', () => {
  it('gives the title as the name', () => {
    assert.deepEqual(readDashboardHead(page('<title>Cost per accountant</title>')), { ok: true, name: 'Cost per accountant', description: null });
  });

  it('reads a Hebrew title', () => {
    assert.deepEqual(readDashboardHead(page('<title>עלות לפי רואה חשבון</title>')), { ok: true, name: 'עלות לפי רואה חשבון', description: null });
  });

  it('decodes the HTML entities of a title', () => {
    const head = readDashboardHead(page('<title>Cost &amp; usage &lt;2026&gt; &#1513;&#x5DC;&#x5d5;&#1501; &quot;x&quot;</title>'));
    assert.deepEqual(head, { ok: true, name: 'Cost & usage <2026> שלום "x"', description: null });
  });

  it('makes one line of a title with spaces and line breaks around and inside it', () => {
    assert.deepEqual(readDashboardHead(page('<title>\n   Cost\n   per day  </title>')), { ok: true, name: 'Cost per day', description: null });
  });

  it('refuses a file with no title, an empty title or a title that is too long', () => {
    assert.deepEqual(readDashboardHead(page('')), { ok: false, code: 'no_title' });
    assert.deepEqual(readDashboardHead(page('<title>  \n </title>')), { ok: false, code: 'no_title' });
    assert.deepEqual(readDashboardHead(page(`<title>${'a'.repeat(MAX_TITLE_LENGTH + 1)}</title>`)), { ok: false, code: 'no_title' });
    assert.equal(readDashboardHead(page(`<title>${'a'.repeat(MAX_TITLE_LENGTH)}</title>`)).ok, true);
  });

  it('reads the description, whatever the order and the quotes of its attributes', () => {
    assert.deepEqual(readDashboardHead(page('<title>A</title><meta name="description" content="The cost of each day &amp; model">')), {
      ok: true,
      name: 'A',
      description: 'The cost of each day & model',
    });
    assert.equal((readDashboardHead(page("<title>A</title><meta content='Second' NAME='Description' />")) as { description: string }).description, 'Second');
    assert.equal((readDashboardHead(page('<title>A</title><meta charset="utf-8"><meta name=description content=Short>')) as { description: string }).description, 'Short');
  });

  it('gives no description when the file has none or an empty one', () => {
    assert.deepEqual(readDashboardHead(page('<title>A</title><meta name="viewport" content="width=device-width">')), { ok: true, name: 'A', description: null });
    assert.deepEqual(readDashboardHead(page('<title>A</title><meta name="description" content="  ">')), { ok: true, name: 'A', description: null });
  });

  it('does not take a title that is not the title of the page', () => {
    const svg = '<svg viewBox="0 0 1 1"><title>Chart of the cost</title></svg>';
    assert.deepEqual(readDashboardHead(page('', svg)), { ok: false, code: 'no_title' });
    assert.deepEqual(readDashboardHead(page('<!-- <title>Old</title> --><script>const t = "<title>In a script</title>";</script>')), { ok: false, code: 'no_title' });
    assert.deepEqual(readDashboardHead(page('<title>The page</title>', svg)), { ok: true, name: 'The page', description: null });
    // An SVG before the head part must not hide the real title.
    assert.deepEqual(readDashboardHead(`${svg}${page('<title>The page</title>')}`), { ok: true, name: 'The page', description: null });
  });
});
