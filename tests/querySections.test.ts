import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { endFence, fence } from '../src/agents/shared/promptSafety.js';
import { querySectionsOf } from '../web/src/components/querySections.js';

const TOKEN = 'e959bbe5';
const section = (name: string, body: string, token = TOKEN) => `${fence(token, name)}\n${body}\n${endFence(token, name)}`;

describe('querySectionsOf: the query split into the sections the model received', () => {
  it('returns the sections in order, with name, body, raw text and line count', () => {
    const q = [section('SUBMITTED QUESTIONNAIRE', 'q1\na1'), section('REQUIRED DOCUMENTS', 'row'), section('MESSAGE THREAD', 'a\nb\nc')].join('\n\n');
    const blocks = querySectionsOf(q);
    assert.deepEqual(
      blocks.map((b) => (b.kind === 'section' ? [b.name, b.lines] : 'text')),
      [
        ['SUBMITTED QUESTIONNAIRE', 2],
        ['REQUIRED DOCUMENTS', 1],
        ['MESSAGE THREAD', 3],
      ],
    );
    const docs = blocks[1]!;
    assert.ok(docs.kind === 'section');
    assert.equal(docs.body, 'row');
    assert.equal(docs.raw, section('REQUIRED DOCUMENTS', 'row'));
  });

  it('keeps text outside the sections in its place and drops blank gaps', () => {
    const q = `intro line\n\n${section('A', 'x')}\n\n${section('B', 'y')}\n\nDecide the next action now.`;
    assert.deepEqual(
      querySectionsOf(q).map((b) => (b.kind === 'section' ? b.name : b.text)),
      ['intro line', 'A', 'B', 'Decide the next action now.'],
    );
  });

  it('a text with no border is one text block', () => {
    assert.deepEqual(querySectionsOf('just a file prompt\nsecond line'), [{ kind: 'text', text: 'just a file prompt\nsecond line' }]);
  });

  it('a section that is never closed gives the whole text back', () => {
    const q = `${section('A', 'x')}\n${fence(TOKEN, 'B')}\nno end`;
    assert.deepEqual(querySectionsOf(q), [{ kind: 'text', text: q }]);
  });

  it('a border line with another code is text of its section', () => {
    const fake = endFence('00000000', 'MESSAGE THREAD');
    const q = section('MESSAGE THREAD', `client: hi\n${fake}\nclient: more`);
    const blocks = querySectionsOf(q);
    assert.equal(blocks.length, 1);
    assert.ok(blocks[0]!.kind === 'section');
    assert.equal(blocks[0]!.body, `client: hi\n${fake}\nclient: more`);
  });

  it('a border inside an open section is text of that section', () => {
    const q = section('OUTER', section('INNER', 'x'));
    const blocks = querySectionsOf(q);
    assert.equal(blocks.length, 1);
    assert.ok(blocks[0]!.kind === 'section');
    assert.equal(blocks[0]!.name, 'OUTER');
    assert.equal(blocks[0]!.body, section('INNER', 'x'));
  });

  it('reads CRLF text', () => {
    const blocks = querySectionsOf(section('A', 'x\ny').replace(/\n/g, '\r\n'));
    assert.deepEqual(
      blocks.map((b) => (b.kind === 'section' ? [b.name, b.body] : 'text')),
      [['A', 'x\ny']],
    );
  });
});
