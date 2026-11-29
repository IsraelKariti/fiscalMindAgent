import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { callTurnsOf, type AnswerItem } from '../web/src/components/callTurns.js';

const call = (turn: number | undefined, name: string, result?: string): AnswerItem => ({
  kind: 'call',
  name,
  args: {},
  ...(turn !== undefined ? { turn } : {}),
  ...(result !== undefined ? { result } : {}),
});

describe('callTurnsOf: the query and the answer of every turn', () => {
  it('three turns: refused, stated, sent', () => {
    const items = [call(1, 'state_vehicle', 'refused: no'), call(2, 'state_vehicle', 'stated: yes'), call(3, 'send_whatsapp_text', 'scheduled')];
    const turns = callTurnsOf('PROMPT', items, 'NOTE');
    assert.equal(turns.length, 3);
    assert.deepEqual(turns[0]!.query, { kind: 'prompt', text: 'PROMPT' });
    assert.deepEqual(turns[1]!.query, { kind: 'results', results: [{ name: 'state_vehicle', text: 'refused: no' }] });
    assert.deepEqual(turns[2]!.query, { kind: 'results', results: [{ name: 'state_vehicle', text: 'stated: yes' }] });
    assert.deepEqual(turns.map((t) => t.answer.length), [1, 1, 1]);
    // Only the last turn's results were not sent back to the model.
    assert.deepEqual(turns.map((t) => t.resultsSent), [true, true, false]);
  });

  it('a turn of two calls: two results, in call order', () => {
    const items = [call(1, 'tie_file', 'approved'), call(1, 'mark_collected', 'done'), call(2, 'send_whatsapp_text', 'scheduled')];
    const turns = callTurnsOf('P', items, null);
    assert.deepEqual(turns[1]!.query, {
      kind: 'results',
      results: [
        { name: 'tie_file', text: 'approved' },
        { name: 'mark_collected', text: 'done' },
      ],
    });
  });

  it('a turn without calls: the next query is the stored corrective note', () => {
    const items: AnswerItem[] = [{ kind: 'text', turn: 1, text: 'thinking aloud' }, call(2, 'send_whatsapp_text', 'scheduled')];
    const turns = callTurnsOf('P', items, 'NOTE');
    assert.deepEqual(turns[0]!.answer, [{ kind: 'text', turn: 1, text: 'thinking aloud' }]);
    assert.deepEqual(turns[1]!.query, { kind: 'note', text: 'NOTE' });
  });

  it('a turn without calls on an older row: the note text is unknown', () => {
    const items: AnswerItem[] = [{ kind: 'text', turn: 1, text: 'thinking aloud' }, call(2, 'send_whatsapp_text', 'scheduled')];
    assert.deepEqual(callTurnsOf('P', items, null)[1]!.query, { kind: 'note', text: null });
  });

  it('text and a call in one turn: the next query is the results', () => {
    const items: AnswerItem[] = [{ kind: 'text', turn: 1, text: 'a remark' }, call(1, 'tie_file', 'approved'), call(2, 'send_whatsapp_text', 'ok')];
    const turns = callTurnsOf('P', items, 'NOTE');
    assert.equal(turns[0]!.answer.length, 2);
    assert.deepEqual(turns[1]!.query, { kind: 'results', results: [{ name: 'tie_file', text: 'approved' }] });
  });

  it('one turn: a single turn that holds the prompt', () => {
    const turns = callTurnsOf('P', [call(1, 'send_whatsapp_text', 'ok')], 'NOTE');
    assert.equal(turns.length, 1);
    assert.equal(turns[0]!.resultsSent, false);
  });

  it('an older row without results: the next query names the tool, its text is unknown', () => {
    const turns = callTurnsOf('P', [call(1, 'add_instance'), call(2, 'conclude')], null);
    assert.deepEqual(turns[1]!.query, { kind: 'results', results: [{ name: 'add_instance', text: null }] });
  });

  it('items without a turn (old rows) belong to turn 1', () => {
    const turns = callTurnsOf('P', [call(undefined, 'tie_file'), call(undefined, 'conclude')], null);
    assert.equal(turns.length, 1);
    assert.equal(turns[0]!.answer.length, 2);
  });

  it('a silent turn the usage knows of: an empty answer, then the note', () => {
    // Turn 2 made no call and wrote no text, so it left no item; the per-turn usage counts three turns.
    const items = [call(1, 'tie_file', 'approved'), call(3, 'send_whatsapp_text', 'ok')];
    const turns = callTurnsOf('P', items, 'NOTE', 3);
    assert.equal(turns.length, 3);
    assert.deepEqual(turns[1]!.answer, []);
    assert.deepEqual(turns[2]!.query, { kind: 'note', text: 'NOTE' });
  });
});
