import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { lastSectionOf, payloadLinesOf, payloadRunsOf, payloadSummaryOf } from '../web/src/components/sentPayload.js';

// openspec `llm-call-modal-raw-payload`: the summary and the marked JSON lines
// the call modal's "raw request as sent" section shows, from a stored body.

const T = 'e959bbe5';
const mark = (ttl?: string) => ({ cache_control: { type: 'ephemeral', ...(ttl ? { ttl } : {}) } });
const text = (t: string, m?: object) => ({ type: 'text', text: t, ...m });

// Eight blocks: the questionnaire, six earlier messages, then the per-run part.
const queryBlocks = [
  text(`--- SUBMITTED QUESTIONNAIRE [${T}] ---\nq\n--- END SUBMITTED QUESTIONNAIRE [${T}] ---\n\n`),
  text(`--- MESSAGE THREAD - EARLIER MESSAGES (chronological) [${T}] ---\n[#1] one`),
  text('\n\n[#2] two'),
  text('\n\n[#3] three'),
  text('\n\n[#4] four'),
  text('\n\n[#5] five'),
  text('\n\n[#6] six', mark('1h')),
  text(`\n--- END MESSAGE THREAD - EARLIER MESSAGES (chronological) [${T}] ---\n\n--- RUN CONTEXT [${T}] ---\nnow\n--- END RUN CONTEXT [${T}] ---`, mark('5m')),
];
const anthropicBody = {
  model: 'claude-opus-5',
  max_tokens: 1000,
  messages: [{ role: 'user', content: queryBlocks }],
  system: [text('You are the planner.', mark('1h'))],
  tools: [{ name: 'send_whatsapp_text', input_schema: { type: 'object' } }],
};

describe('payloadSummaryOf', () => {
  it('Anthropic, one turn: 8 blocks and three marks with their places', () => {
    assert.deepEqual(payloadSummaryOf('anthropic', anthropicBody), {
      blocks: 8,
      marks: [
        { at: 'system', ttl: '1h' },
        { at: 'input', block: 7, section: 'MESSAGE THREAD - EARLIER MESSAGES (chronological)', newest: false, ttl: '1h' },
        { at: 'input', block: 8, section: 'RUN CONTEXT', newest: true, ttl: '5m' },
      ],
    });
  });

  it('Anthropic, a later turn: the moving mark is on the newest message', () => {
    const later = {
      ...anthropicBody,
      messages: [
        { role: 'user', content: queryBlocks.slice(0, 7).concat(text('tail')) },
        { role: 'assistant', content: [{ type: 'tool_use', id: 'c1', name: 'send_whatsapp_text', input: {} }] },
        { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'c1', content: 'done', ...mark('5m') }] },
      ],
    };
    const s = payloadSummaryOf('anthropic', later);
    assert.equal(s.blocks, 8);
    assert.deepEqual(s.marks.map((m) => m.at), ['system', 'input', 'last_message']);
    assert.deepEqual(s.marks[2], { at: 'last_message', ttl: '5m' });
  });

  it('Anthropic with no mark, a string query, and a mark without a lifetime', () => {
    assert.deepEqual(payloadSummaryOf('anthropic', { model: 'm', messages: [{ role: 'user', content: 'hello' }] }), { blocks: 1, marks: [] });
    const s = payloadSummaryOf('anthropic', { messages: [{ role: 'user', content: [text('a', mark())] }] });
    assert.deepEqual(s.marks, [{ at: 'input', block: 1, section: null, newest: true, ttl: null }]);
  });

  it('OpenAI: no marks; a continuing turn carries no query', () => {
    assert.deepEqual(payloadSummaryOf('openai', { model: 'gpt', input: 'the query', instructions: 's' }), { blocks: 1, marks: [] });
    assert.deepEqual(payloadSummaryOf('openai', { model: 'gpt', previous_response_id: 'r1', input: [{ type: 'function_call_output' }] }), { blocks: null, marks: [] });
    // openspec `openai-loop-resend-instructions`: a continuing turn carries the instructions again; it still carries no query.
    assert.deepEqual(
      payloadSummaryOf('openai', { model: 'gpt', previous_response_id: 'r1', instructions: 's', input: [{ type: 'function_call_output' }] }),
      { blocks: null, marks: [] },
    );
  });

  it('Gemini: the parts of the first content', () => {
    assert.deepEqual(payloadSummaryOf('gemini', { model: 'g', contents: 'q' }), { blocks: 1, marks: [] });
    assert.deepEqual(payloadSummaryOf('gemini', { model: 'g', contents: [{ role: 'user', parts: [{ text: 'a' }, { text: 'b' }] }] }), { blocks: 2, marks: [] });
  });

  it('a body that is not an object has nothing to summarize', () => {
    assert.deepEqual(payloadSummaryOf('anthropic', null), { blocks: null, marks: [] });
  });
});

describe('lastSectionOf', () => {
  it('names the last opening border and ignores closing borders', () => {
    assert.equal(lastSectionOf(`--- A [${T}] ---\nx\n--- END A [${T}] ---\n--- B (b, c) [${T}] ---\ny`), 'B (b, c)');
    assert.equal(lastSectionOf('no border here'), null);
  });
});

describe('payloadLinesOf', () => {
  it('is JSON.stringify(body, null, 2), line for line', () => {
    const odd = { a: [], b: {}, c: [1, 'two', null, true], d: { e: 'line\nbreak "quoted"', f: undefined }, g: 'עברית' };
    for (const body of [anthropicBody, odd, [1, [2, []]], 'text', 5, null]) {
      assert.equal(payloadLinesOf(body).map((l) => l.text).join('\n'), JSON.stringify(body, null, 2));
    }
  });

  it('flags every line of an object that carries a mark, and nothing else', () => {
    const lines = payloadLinesOf({ messages: [{ role: 'user', content: [text('plain'), text('marked', mark('1h'))] }] });
    const marked = lines.filter((l) => l.mark !== null);
    assert.deepEqual([...new Set(marked.map((l) => l.mark))], ['1h']);
    assert.ok(marked[0]!.text.trim() === '{' && marked.at(-1)!.text.trim() === '}');
    assert.ok(marked.some((l) => l.text.includes('"marked"')));
    assert.ok(marked.some((l) => l.text.includes('"cache_control"')));
    assert.equal(lines.some((l) => l.mark !== null && l.text.includes('"plain"')), false);
    assert.equal(lines.find((l) => l.text.includes('"role"'))!.mark, null);
  });

  it('a mark without a lifetime is flagged with an empty lifetime', () => {
    assert.ok(payloadLinesOf(text('a', mark())).every((l) => l.mark === ''));
  });
});

describe('payloadRunsOf', () => {
  it('joins neighbours with the same flag and keeps the whole text', () => {
    const lines = payloadLinesOf(anthropicBody);
    const runs = payloadRunsOf(lines);
    assert.equal(runs.map((r) => r.text).join('\n'), JSON.stringify(anthropicBody, null, 2));
    assert.deepEqual(runs.filter((r) => r.mark !== null).map((r) => r.mark), ['1h', '5m', '1h']);
  });

  it('two marked neighbours with the same lifetime stay two blocks', () => {
    const body = { content: [text('a', mark('5m')), text('b', mark('5m')), text('c')] };
    const runs = payloadRunsOf(payloadLinesOf(body));
    assert.deepEqual(runs.filter((r) => r.mark !== null).map((r) => r.mark), ['5m', '5m']);
    assert.equal(runs.map((r) => r.text).join('\n'), JSON.stringify(body, null, 2));
  });
});
