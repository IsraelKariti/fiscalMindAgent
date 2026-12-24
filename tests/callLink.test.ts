import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { callDetailsText, callIdOfText, callLinkOf, compareTargetOfText, initialShownOf, initialTurnOf, isCallHash, runNumbersOf, parseCallHash, toolCallArgsText, toolCallCopyText, withNamedIds } from '../web/src/components/callLink.js';

const ID = '7d1b2e6a-5c3f-4a9e-8b0d-2f4c6e8a1b3d';
const ORIGIN = 'https://agent.fiscalmind.app';

test('callLinkOf: origin + #/llm-calls/<id>', () => {
  assert.equal(callLinkOf(ID, ORIGIN), `${ORIGIN}/#/llm-calls/${ID}`);
});

test('isCallHash: one call only, never the bare browser or other namespaces', () => {
  assert.equal(isCallHash(`#/llm-calls/${ID}`), true);
  assert.equal(isCallHash('#/llm-calls/x'), true);
  assert.equal(isCallHash('#/llm-calls'), false);
  assert.equal(isCallHash('#/llm-calls/'), false);
  assert.equal(isCallHash(`#/steps/${ID}`), false);
  assert.equal(isCallHash('#/'), false);
  assert.equal(isCallHash(''), false);
});

test('parseCallHash: valid link, with and without a trailing slash', () => {
  assert.equal(parseCallHash(`#/llm-calls/${ID}`), ID);
  assert.equal(parseCallHash(`#/llm-calls/${ID}/`), ID);
});

test('parseCallHash: not a uuid, a stray %, other hashes → null', () => {
  assert.equal(parseCallHash('#/llm-calls/not-a-uuid'), null);
  assert.equal(parseCallHash('#/llm-calls/%E0%A4%A'), null);
  assert.equal(parseCallHash('#/llm-calls'), null);
  assert.equal(parseCallHash(`#/llm-calls/${ID}/extra`), null);
  assert.equal(parseCallHash(`#/steps/${ID}`), null);
});

test('callDetailsText: link first, then the whole call as JSON, nothing dropped', () => {
  const call = {
    id: ID,
    createdAt: '2026-10-09T08:00:00.000Z',
    purpose: 'planner',
    provider: 'gemini',
    model: 'gemini-2.5-pro',
    status: 'ok',
    error: null,
    attempts: 1,
    durationMs: 1234,
    clientId: '32107d96-4599-4484-9fa6-0c134ba4586d',
    clientName: 'Test Client',
    clientFileId: null,
    clientFileName: null,
    request: {
      model: 'gemini-2.5-pro',
      systemInstruction: 'You are the planner.',
      contents: [{ role: 'user', parts: [{ text: 'What next?' }] }],
      config: { responseJsonSchema: { type: 'object' } },
    },
    response: '{"decision":"collect"}',
  };
  const text = callDetailsText(call, ORIGIN);
  const [firstLine, blank, ...rest] = text.split('\n');
  assert.equal(firstLine, callLinkOf(ID, ORIGIN));
  assert.equal(blank, '');
  const parsed = JSON.parse(rest.join('\n'));
  assert.deepEqual(parsed, call);
  assert.deepEqual(parsed.request, call.request);
  assert.equal(parsed.response, call.response);
  assert.equal(parsed.clientFileId, null);
  assert.equal(parsed.clientFileName, null);
});

// openspec `llm-call-cache-usage`: the pasted JSON says how many tokens the
// input price applied to, right after the stored total.
test('callDetailsText: the full-price input count follows the stored input total', () => {
  const call = { id: ID, inputTokens: 54_193, outputTokens: 727, cachedTokens: 42_768, cacheWriteTokens: 0 };
  const parsed = JSON.parse(callDetailsText(call, ORIGIN).split('\n').slice(2).join('\n'));
  assert.equal(parsed.inputTokens, 54_193);
  assert.equal(parsed.fullPriceInputTokens, 11_425);
  assert.deepEqual(Object.keys(parsed).slice(0, 3), ['id', 'inputTokens', 'fullPriceInputTokens']);
});

// openspec `conversation-trace` (adapter-translation-visible): the copied
// details carry the request as sent next to the declared one.
test('callDetailsText: the sent copy of the request is in the pasted JSON', () => {
  const call = {
    id: ID,
    request: {
      model: 'claude-opus-5',
      config: { responseJsonSchema: { type: 'object', properties: { evidence: { type: ['string', 'null'] } }, required: ['evidence'] } },
      sent: { provider: 'anthropic', responseJsonSchema: { type: 'object', properties: { evidence: { type: 'string' } } }, strict: true, omitted: ['temperature'] },
    },
  };
  const text = callDetailsText(call, ORIGIN);
  const pasted = JSON.parse(text.slice(text.indexOf('\n\n') + 2)) as typeof call;
  assert.deepEqual(pasted.request.sent, call.request.sent);
  assert.deepEqual(pasted.request.config, call.request.config);
});

const NAMES = {
  documents: { 'a1ac6b1f-28ac-4439-9d44-f7905d6770fe': 'pension balance — Phoenix' },
  files: { '1c52e631-fe6a-41c1-a549-2fe8b0fde0eb': 'whatsapp-media-20261125-131858.pdf' },
};

test('withNamedIds: a name field right after each known id, ids untouched, order kept', () => {
  const args = {
    file_id: '1c52e631-fe6a-41c1-a549-2fe8b0fde0eb',
    document_id: 'a1ac6b1f-28ac-4439-9d44-f7905d6770fe',
    evidence_message_id: 'b330924b-1ffa-40f4-a5ba-af852c21818e',
    evidence_quote: '',
  };
  const out = withNamedIds(args, NAMES) as Record<string, unknown>;
  assert.deepEqual(Object.keys(out), ['file_id', 'file_name', 'document_id', 'document_name', 'evidence_message_id', 'evidence_quote']);
  assert.equal(out.file_id, args.file_id);
  assert.equal(out.file_name, 'whatsapp-media-20261125-131858.pdf');
  assert.equal(out.document_id, args.document_id);
  assert.equal(out.document_name, 'pension balance — Phoenix');
  assert.equal('evidence_message_name' in out, false);
});

test('withNamedIds: an id list gains a names list; an unknown id keeps its id in place', () => {
  const args = { anchor_document_id: 'a1ac6b1f-28ac-4439-9d44-f7905d6770fe', name: 'x', file_ids: ['1c52e631-fe6a-41c1-a549-2fe8b0fde0eb', 'deleted'] };
  const out = withNamedIds(args, NAMES) as Record<string, unknown>;
  assert.deepEqual(Object.keys(out), ['anchor_document_id', 'anchor_document_name', 'name', 'file_ids', 'file_names']);
  assert.deepEqual(out.file_names, ['whatsapp-media-20261125-131858.pdf', 'deleted']);
  assert.deepEqual(withNamedIds({ file_ids: ['deleted'] }, NAMES), { file_ids: ['deleted'] });
});

test('withNamedIds: no names map (older server) or a non-object leaves the args as they are', () => {
  const args = { document_id: 'a1ac6b1f-28ac-4439-9d44-f7905d6770fe' };
  assert.deepEqual(withNamedIds(args, undefined), args);
  assert.deepEqual(withNamedIds(args, { documents: {}, files: {} }), args);
  assert.equal(withNamedIds('text', NAMES), 'text');
  assert.equal(withNamedIds(null, NAMES), null);
});

// openspec `admin-model-comparison`: the link field of the model comparison screen.

test('callIdOfText: a call link of this host or of another one, and a bare id', () => {
  assert.equal(callIdOfText(`${ORIGIN}/#/llm-calls/${ID}`), ID);
  assert.equal(callIdOfText(`http://localhost:5173/#/llm-calls/${ID}`), ID);
  assert.equal(callIdOfText(`  ${ID}\n`), ID);
  assert.equal(callIdOfText(ID.toUpperCase()), ID);
});

test('callIdOfText: the last id of a text with several, null for a text with none', () => {
  const other = '11111111-2222-4333-8444-555555555555';
  assert.equal(callIdOfText(`${ORIGIN}/#/as/a@b.c/agents/${other}/llm-calls/${ID}`), ID);
  assert.equal(callIdOfText('planner call from yesterday'), null);
  assert.equal(callIdOfText(''), null);
});

test('initialTurnOf: the turn of the newest saved run, the first turn when nothing is saved', () => {
  assert.equal(initialTurnOf([]), 1);
  assert.equal(initialTurnOf([{ turn: 1, createdAt: '2026-12-19T10:00:00.000Z' }, { turn: 2, createdAt: '2026-12-20T10:00:00.000Z' }]), 2);
  assert.equal(initialTurnOf([{ turn: 3, createdAt: '2026-12-20T10:00:00.000Z' }, { turn: 1, createdAt: '2026-12-20T11:00:00.000Z' }]), 1);
});

test('initialShownOf: the run of the address and its turn; an unknown run falls back to the newest run', () => {
  const runs = [
    { id: 'run-new', turn: 1, createdAt: '2026-12-20T11:00:00.000Z' },
    { id: 'run-old', turn: 2, createdAt: '2026-12-19T10:00:00.000Z' },
  ];
  assert.deepEqual(initialShownOf(runs, 'run-old'), { turn: 2, runId: 'run-old' });
  assert.deepEqual(initialShownOf(runs, 'run-new'), { turn: 1, runId: 'run-new' });
  assert.deepEqual(initialShownOf(runs, 'run-of-another-call'), { turn: 1, runId: null });
  assert.deepEqual(initialShownOf(runs, null), { turn: 1, runId: null });
  assert.deepEqual(initialShownOf([], 'run-old'), { turn: 1, runId: null });
});

test('compareTargetOfText: a comparison link names its call and its run; any other text is a call', () => {
  const RUN = '0b6f3c1e-2d4a-4f5b-9c7d-8e1a2b3c4d5e';
  assert.deepEqual(compareTargetOfText(`${ORIGIN}/#/compare/${ID}/${RUN}`), { callId: ID, runId: RUN });
  assert.deepEqual(compareTargetOfText(`  http://localhost:5173/#/compare/${ID.toUpperCase()}/${RUN.toUpperCase()}  `), { callId: ID, runId: RUN });
  assert.deepEqual(compareTargetOfText(`${ORIGIN}/#/compare/${ID}`), { callId: ID, runId: null });
  assert.deepEqual(compareTargetOfText(`${ORIGIN}/#/llm-calls/${ID}`), { callId: ID, runId: null });
  assert.deepEqual(compareTargetOfText(ID), { callId: ID, runId: null });
  assert.equal(compareTargetOfText('planner call from yesterday'), null);
});

test('runNumbersOf: runs of one turn and one model are numbered by time, the oldest is 1', () => {
  const runs = [
    { id: 'h3', turn: 1, model: 'claude-haiku-5-5', createdAt: '2026-12-20T12:00:00.000Z' },
    { id: 'o1', turn: 1, model: 'claude-opus-5-5', createdAt: '2026-12-20T11:30:00.000Z' },
    { id: 'h2', turn: 1, model: 'claude-haiku-5-5', createdAt: '2026-12-20T11:00:00.000Z' },
    { id: 'h1', turn: 1, model: 'claude-haiku-5-5', createdAt: '2026-12-20T10:00:00.000Z' },
    { id: 't2', turn: 2, model: 'claude-haiku-5-5', createdAt: '2026-12-20T09:00:00.000Z' },
  ];
  const numbers = runNumbersOf(runs);
  assert.deepEqual(numbers.get('h1'), { number: 1, total: 3 });
  assert.deepEqual(numbers.get('h2'), { number: 2, total: 3 });
  assert.deepEqual(numbers.get('h3'), { number: 3, total: 3 });
  assert.deepEqual(numbers.get('o1'), { number: 1, total: 1 });
  assert.deepEqual(numbers.get('t2'), { number: 1, total: 1 });
  // A fourth run keeps the older numbers.
  const more = runNumbersOf([{ id: 'h4', turn: 1, model: 'claude-haiku-5-5', createdAt: '2026-12-20T13:00:00.000Z' }, ...runs]);
  assert.deepEqual(more.get('h2'), { number: 2, total: 4 });
  assert.deepEqual(more.get('h4'), { number: 4, total: 4 });
});

// openspec `planner-answer-tools`: the copy button of a tool call box copies the tool name and the parameters.
test('toolCallCopyText: the tool name on the first line, then the parameters as the box shows them', () => {
  const args = { document_id: 'a1ac6b1f-28ac-4439-9d44-f7905d6770fe', resolution: 'required' };
  const text = toolCallCopyText('set_required', args, NAMES);
  const [first, ...rest] = text.split('\n');
  assert.equal(first, 'set_required');
  assert.equal(rest.join('\n'), toolCallArgsText(args, NAMES));
  assert.deepEqual(JSON.parse(rest.join('\n')), { document_id: args.document_id, document_name: 'pension balance — Phoenix', resolution: 'required' });
  // No names on the record: the parameters are copied as they were sent.
  assert.equal(toolCallCopyText('conclude', {}, undefined), 'conclude\n{}');
});
