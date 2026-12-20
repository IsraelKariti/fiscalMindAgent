import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';

// openspec `llm-call-modal-raw-payload`: a planner call row keeps the request
// body of every turn exactly as it was handed to the provider. The adapters
// report the object they send (the fetch stub sees the same thing on the
// wire), no key is part of it, and only the planner stage stores it.

for (const [key, value] of Object.entries({
  DATABASE_URL: 'postgres://test',
  REDIS_URL: 'redis://test',
  GEMINI_API_KEY: 'gemini-secret-key',
  ANTHROPIC_API_KEY: 'anthropic-secret-key',
  OPENAI_API_KEY: 'openai-secret-key',
  SECRET_ENC_KEY: 'test-secret-enc-key-test-secret-enc-key-test-secret',
  RESEND_API_KEY: 'test',
})) {
  process.env[key] ??= value;
}

const { generateContentAnthropic, anthropicBodyOf } = await import('../src/llm/anthropic.js');
const { generateContentOpenAI, openAiBodyOf } = await import('../src/llm/openai.js');
const { geminiBodyOf, sentBodiesForRow, sentBodiesOf, SENT_BODY_PURPOSES } = await import('../src/llm/requestLog.js');
const { toolRequestConfig } = await import('../src/llm/toolTransport.js');
type Transcript = import('../src/llm/toolLoop.js').TranscriptItem[];

const tools = [
  { name: 'send_whatsapp_text', description: 'Sends a message', parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'], additionalProperties: false } },
];
const schema = {
  type: 'object',
  required: ['ok', 'note'],
  properties: { ok: { type: 'boolean' }, note: { type: ['string', 'null'] } },
  additionalProperties: false,
};

// A planner-shaped request: the query cut into four blocks; the second and the third each end a reusable start.
const contents = 'questionnaire\n\nearlier message 1\n\nstable sections\n\nvolatile sections and new messages';
const cuts = [contents.indexOf('earlier'), contents.indexOf('stable') - 2, contents.indexOf('volatile') - 2];
const plannerRequest = {
  model: 'claude-test',
  contents,
  inputBlocks: { cuts, cacheBoundaries: [1, 2] },
  continuation: { terminalTools: ['send_whatsapp_text'], maxTurns: 6 },
  config: { systemInstruction: 'You are the planner.', temperature: 0, ...toolRequestConfig(tools), httpOptions: { timeout: 60_000 } },
};
const schemaRequest = {
  model: 'claude-test',
  contents: 'text under review',
  config: { temperature: 0, responseMimeType: 'application/json', responseJsonSchema: schema, httpOptions: { timeout: 60_000 } },
};
const transcript: Transcript = [
  { kind: 'model', turn: 1, calls: [{ id: 'call_1', name: 'send_whatsapp_text', args: { text: 'hi' } }], text: '', responseId: 'resp_1' },
  { kind: 'results', turn: 1, results: [{ id: 'call_1', name: 'send_whatsapp_text', output: 'done' }] },
];

const captured: { url: string; body: unknown; headers: string }[] = [];
let reply: unknown = {};
const realFetch = globalThis.fetch;
before(() => {
  globalThis.fetch = (async (url: unknown, init?: { body?: unknown; headers?: unknown }) => {
    captured.push({ url: String(url), body: JSON.parse(String(init?.body ?? '{}')), headers: JSON.stringify(init?.headers ?? {}) });
    return new Response(JSON.stringify(reply), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
});
after(() => {
  globalThis.fetch = realFetch;
});

const anthropicReply = {
  id: 'msg_1',
  type: 'message',
  role: 'assistant',
  model: 'm',
  content: [{ type: 'text', text: '{"ok":true}' }],
  stop_reason: 'end_turn',
  stop_sequence: null,
  usage: { input_tokens: 5, output_tokens: 3 },
};
const openAiReply = {
  id: 'resp_2',
  output: [{ type: 'message', content: [{ type: 'output_text', text: '{"ok":true,"note":null}' }] }],
  usage: { input_tokens: 5, output_tokens: 3, output_tokens_details: { reasoning_tokens: 0 }, input_tokens_details: { cached_tokens: 0 } },
};

/** Sends through the adapter and returns what it reported next to what went over the wire. */
async function sendAnthropic(request: Record<string, unknown>) {
  captured.length = 0;
  reply = anthropicReply;
  let reported: unknown;
  await generateContentAnthropic(request as never, undefined, (body) => {
    reported = body;
  });
  assert.equal(captured.length, 1);
  return { reported, wire: captured[0]!.body as Record<string, unknown> };
}
async function sendOpenAi(request: Record<string, unknown>) {
  captured.length = 0;
  reply = openAiReply;
  let reported: unknown;
  await generateContentOpenAI(request as never, (body) => {
    reported = body;
  });
  assert.equal(captured.length, 1);
  return { reported, wire: captured[0]!.body as Record<string, unknown> };
}
const roundTrip = (x: unknown) => JSON.parse(JSON.stringify(x)) as Record<string, unknown>;

describe('Anthropic adapter reports the body it sends', () => {
  it('planner request: the blocks and the four cache marks are in the reported body and on the wire', async () => {
    const { reported, wire } = await sendAnthropic(plannerRequest);
    assert.deepEqual(roundTrip(reported), wire);
    assert.deepEqual(roundTrip(reported), roundTrip(anthropicBodyOf(plannerRequest as never)));
    const system = wire.system as { text: string; cache_control?: { ttl: string } }[];
    assert.equal(system[0]!.text, 'You are the planner.');
    assert.ok(system[0]!.cache_control, 'the instructions carry a mark');
    const blocks = (wire.messages as { content: { text: string; cache_control?: { ttl: string } }[] }[])[0]!.content;
    assert.deepEqual(blocks.map((b) => b.text).join(''), contents);
    assert.equal(blocks.length, 4);
    assert.equal(blocks[0]!.cache_control, undefined);
    assert.ok(blocks[1]!.cache_control, 'the end of the earlier conversation carries a mark');
    assert.ok(blocks[2]!.cache_control, 'the end of the stable sections carries a mark');
    assert.equal(blocks[2]!.text, '\n\nstable sections');
    assert.deepEqual(blocks[3]!.cache_control, { type: 'ephemeral', ttl: '5m' });
    assert.equal((JSON.stringify(wire).match(/"cache_control"/g) ?? []).length, 4, 'never more than the four marks the provider allows');
    assert.equal((wire.tools as unknown[]).length, 1);
    assert.equal('temperature' in wire, false);
  });

  it('schema stage: the reported body is the wire body', async () => {
    const { reported, wire } = await sendAnthropic(schemaRequest);
    assert.deepEqual(roundTrip(reported), wire);
    assert.ok(wire.output_config);
  });

  it('a later turn of a tool loop: the tool calls and results are in the body', async () => {
    const { reported, wire } = await sendAnthropic({ ...plannerRequest, transcript });
    assert.deepEqual(roundTrip(reported), wire);
    const messages = wire.messages as { role: string; content: { type: string; cache_control?: unknown }[] }[];
    assert.deepEqual(messages.map((m) => m.role), ['user', 'assistant', 'user']);
    assert.equal(messages[2]!.content[0]!.type, 'tool_result');
    assert.ok(messages[2]!.content.at(-1)!.cache_control, 'the moving mark sits on the newest message');
  });

  it('the body holds no key, no header and no timeout', async () => {
    const { reported } = await sendAnthropic(plannerRequest);
    const text = JSON.stringify(reported);
    assert.equal(text.includes(process.env.ANTHROPIC_API_KEY!), false);
    assert.equal(/api[-_]?key|authorization|timeout/i.test(text), false);
  });
});

describe('OpenAI adapter reports the body it sends', () => {
  it('schema stage', async () => {
    const { reported, wire } = await sendOpenAi({ ...schemaRequest, model: 'gpt-test' });
    assert.deepEqual(roundTrip(reported), wire);
    assert.deepEqual(roundTrip(reported), roundTrip(openAiBodyOf({ ...schemaRequest, model: 'gpt-test' } as never)));
    assert.ok(wire.text);
  });

  it('tool stage, first turn and a later turn', async () => {
    const first = await sendOpenAi({ ...plannerRequest, model: 'gpt-test' });
    assert.deepEqual(roundTrip(first.reported), first.wire);
    assert.equal(first.wire.instructions, 'You are the planner.');
    assert.equal((first.wire.tools as unknown[]).length, 1);
    const later = await sendOpenAi({ ...plannerRequest, model: 'gpt-test', transcript });
    assert.deepEqual(roundTrip(later.reported), later.wire);
    assert.equal(later.wire.previous_response_id, 'resp_1');
    // openspec `openai-loop-resend-instructions`: the provider does not keep the
    // instructions between responses, so a later turn carries them again.
    assert.equal(later.wire.instructions, first.wire.instructions);
    assert.deepEqual(later.wire.input, [{ type: 'function_call_output', call_id: 'call_1', output: 'done' }]);
    assert.equal((later.wire.tools as unknown[]).length, 1);
  });

  it('tool stage, the corrective turn carries the instructions too', async () => {
    const corrective: Transcript = [
      { kind: 'model', turn: 1, calls: [], text: 'I will answer in text.', responseId: 'resp_1' },
      { kind: 'user', turn: 1, text: 'NOTE: end the run' },
    ];
    const { reported, wire } = await sendOpenAi({ ...plannerRequest, model: 'gpt-test', transcript: corrective });
    assert.deepEqual(roundTrip(reported), wire);
    assert.equal(wire.previous_response_id, 'resp_1');
    assert.equal(wire.instructions, 'You are the planner.');
    assert.deepEqual(wire.input, [{ role: 'user', content: [{ type: 'input_text', text: 'NOTE: end the run' }] }]);
  });

  it('tool stage with no system instructions: a later turn has no instructions key', async () => {
    const { systemInstruction: _dropped, ...config } = plannerRequest.config;
    void _dropped;
    const { wire } = await sendOpenAi({ ...plannerRequest, model: 'gpt-test', config, transcript });
    assert.equal(wire.previous_response_id, 'resp_1');
    assert.equal('instructions' in wire, false);
  });

  it('the key travels in the header only', async () => {
    const { reported } = await sendOpenAi({ ...plannerRequest, model: 'gpt-test' });
    assert.ok(captured[0]!.headers.includes(process.env.OPENAI_API_KEY!), 'the stub saw the key in the header');
    const text = JSON.stringify(reported);
    assert.equal(text.includes(process.env.OPENAI_API_KEY!), false);
    assert.equal(/authorization|bearer/i.test(text), false);
  });
});

describe('geminiBodyOf', () => {
  it('is the request without the transport settings', () => {
    const request = { model: 'gemini-test', contents: 'x', config: { systemInstruction: 's', temperature: 0, httpOptions: { timeout: 1 } } };
    assert.deepEqual(geminiBodyOf(request), { model: 'gemini-test', contents: 'x', config: { systemInstruction: 's', temperature: 0 } });
    assert.deepEqual(request.config.httpOptions, { timeout: 1 }, 'the request itself is untouched');
    assert.deepEqual(geminiBodyOf({ model: 'm' }), { model: 'm' });
  });
});

describe('what a call row stores', () => {
  const bodyA = { model: 'm', turn: 1 };
  const bodyB = { model: 'm', turn: 2 };

  it('only the planner stage keeps bodies', () => {
    assert.deepEqual([...SENT_BODY_PURPOSES], ['planner']);
    assert.deepEqual(sentBodiesForRow('planner', { response: { sentBodies: [bodyA] } }), [bodyA]);
    assert.equal(sentBodiesForRow('file_classification', { response: { sentBodies: [bodyA] } }), null);
    assert.equal(sentBodiesForRow('document_extraction', { error: Object.assign(new Error('x'), { sentBody: bodyA }) }), null);
  });

  it('a tool loop stores one body per turn, in order', () => {
    assert.deepEqual(sentBodiesForRow('planner', { response: { sentBodies: [bodyA, bodyB] } }), [bodyA, bodyB]);
  });

  it('an answer without a body stores none', () => {
    assert.equal(sentBodiesOf({ text: 'x' }), null);
    assert.equal(sentBodiesOf({ sentBodies: [] }), null);
    assert.equal(sentBodiesForRow('planner', { response: { text: 'x' } }), null);
  });

  it('a failed call stores the turns sent before the failure, else the last attempt', () => {
    const failed = Object.assign(new Error('status 500'), { sentBody: bodyB });
    assert.deepEqual(sentBodiesForRow('planner', { error: failed, sentBodies: [bodyA, bodyB] }), [bodyA, bodyB]);
    assert.deepEqual(sentBodiesForRow('planner', { error: failed }), [bodyB]);
    assert.deepEqual(sentBodiesForRow('planner', { error: failed, sentBodies: [] }), [bodyB]);
    assert.equal(sentBodiesForRow('planner', { error: new Error('nothing was sent') }), null);
    assert.equal(sentBodiesForRow('planner', { error: 'a string' }), null);
  });
});
