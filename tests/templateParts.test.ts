import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { splitTemplateParts } from '../web/src/components/admin/templateParts.js';

// openspec `admin-agent-type-page`, "The template block is shown as parts":
// the agent type screen cuts the template at each line that opens with a bold title.

const ANNUAL_REPORT = 'src/agents/annualReport/prompt.md';
const TEMPLATES = ['src/agents/declarationOfCapital/prompt.md', ANNUAL_REPORT];

const join = (text: string) =>
  splitTemplateParts(text)
    .map((p) => p.text)
    .join('');

for (const file of TEMPLATES) {
  test(`${file}: the parts joined in order equal the template, character for character`, () => {
    const text = readFileSync(file, 'utf8');
    assert.equal(join(text), text);
  });

  test(`${file}: the first part is the opening, and every later part has a title`, () => {
    const parts = splitTemplateParts(readFileSync(file, 'utf8'));
    assert.ok(parts.length > 10, `only ${parts.length} parts`);
    assert.equal(parts[0]?.title, '');
    for (const part of parts.slice(1)) assert.ok(part.title.length > 0);
    const titles = parts.map((p) => p.title);
    assert.ok(titles.includes('מטרה'));
    assert.ok(titles.includes('פעולה 1: בירור (הכלי `set_required`)'));
    assert.ok(titles.includes('קביעת `send_at`'));
  });
}

test('the annual report template has its intake questions part', () => {
  const titles = splitTemplateParts(readFileSync(ANNUAL_REPORT, 'utf8')).map((p) => p.title);
  assert.ok(titles.includes('שאלות הבירור הקבועות (מקטע INTAKE QUESTIONS, הכלי `record_answer`)'));
});

test('a title with text on the same line: the title loses its colon, the part keeps the whole line', () => {
  const parts = splitTemplateParts('opening\n\n**Goal:** settle every row.\nmore\n');
  assert.deepEqual(parts, [
    { title: '', text: 'opening\n\n' },
    { title: 'Goal', text: '**Goal:** settle every row.\nmore\n' },
  ]);
});

test('bold text in a list item starts no part', () => {
  const parts = splitTemplateParts('**Statuses**\n- **`not_required`** - no asset.\n- **`pending`** - waiting.\n');
  assert.equal(parts.length, 1);
  assert.equal(parts[0]?.title, 'Statuses');
});

test('a template that opens with a title has no opening part', () => {
  assert.deepEqual(
    splitTemplateParts('**A**\none\n**B**\ntwo').map((p) => p.title),
    ['A', 'B'],
  );
});

test('a text with no bold title line is one part', () => {
  const text = 'line one\nline two\n';
  assert.deepEqual(splitTemplateParts(text), [{ title: '', text }]);
});

test('line breaks of both kinds and an empty text survive the cut', () => {
  const text = 'open\r\n\r\n**A**\r\none\r\n\r\n**B:** two';
  assert.equal(join(text), text);
  assert.deepEqual(splitTemplateParts(''), []);
});
