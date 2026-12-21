import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { originalAnswerOfTurn, rerunBodyOf, rerunEligibility, rerunModelsFor, rerunResponseOf } from '../src/llm/callRerun.js';
import { LLM_MODEL_OPTIONS } from '../src/llm/modelCatalog.js';

// openspec `admin-model-comparison`: the rules of a rerun, with no network.

const storedBody = {
  model: 'claude-sonnet-5-5',
  max_tokens: 16000,
  system: [{ type: 'text', text: 'instructions', cache_control: { type: 'ephemeral', ttl: '1h' } }],
  messages: [{ role: 'user', content: [{ type: 'text', text: 'block one', cache_control: { type: 'ephemeral', ttl: '1h' } }, { type: 'text', text: 'block two' }] }],
  tools: [{ name: 'wait', description: 'write nothing now', input_schema: { type: 'object', properties: {} } }],
  tool_choice: { type: 'auto' },
};

describe('rerunBodyOf', () => {
  it('changes the model and nothing else', () => {
    const body = rerunBodyOf(storedBody, 'claude-opus-5-5')!;
    assert.equal(body.model, 'claude-opus-5-5');
    const { model: _sent, ...rest } = body;
    const { model: _stored, ...storedRest } = storedBody;
    void _sent;
    void _stored;
    assert.deepEqual(rest, storedRest);
    assert.deepEqual(Object.keys(body), Object.keys(storedBody));
  });

  it('leaves the stored body untouched', () => {
    rerunBodyOf(storedBody, 'claude-opus-5-5');
    assert.equal(storedBody.model, 'claude-sonnet-5-5');
  });

  it('has nothing to send for a body that is not an object', () => {
    assert.equal(rerunBodyOf(null, 'claude-opus-5-5'), null);
    assert.equal(rerunBodyOf('text', 'claude-opus-5-5'), null);
    assert.equal(rerunBodyOf([storedBody], 'claude-opus-5-5'), null);
  });
});

describe('rerunEligibility', () => {
  it('accepts an Anthropic planner call that stores its requests', () => {
    assert.deepEqual(rerunEligibility({ purpose: 'planner', provider: 'anthropic', sentBodies: [storedBody, storedBody] }), { ok: true, turns: 2 });
  });

  it('refuses another stage first, whatever else holds', () => {
    assert.deepEqual(rerunEligibility({ purpose: 'file_classification', provider: 'openai', sentBodies: null }), { ok: false, reason: 'not_planner' });
  });

  it('refuses a planner call with no stored request before it looks at the provider', () => {
    assert.deepEqual(rerunEligibility({ purpose: 'planner', provider: 'openai', sentBodies: null }), { ok: false, reason: 'no_stored_request' });
    assert.deepEqual(rerunEligibility({ purpose: 'planner', provider: 'anthropic', sentBodies: [] }), { ok: false, reason: 'no_stored_request' });
  });

  it('refuses a stored planner call of another provider', () => {
    assert.deepEqual(rerunEligibility({ purpose: 'planner', provider: 'openai', sentBodies: [{}] }), { ok: false, reason: 'provider_not_supported' });
    assert.deepEqual(rerunEligibility({ purpose: 'planner', provider: 'gemini', sentBodies: [{}] }), { ok: false, reason: 'provider_not_supported' });
  });
});

describe('rerunModelsFor', () => {
  it('lists the models of the same provider only, in list order', () => {
    const models = rerunModelsFor('anthropic', LLM_MODEL_OPTIONS);
    assert.ok(models.length > 0);
    assert.ok(models.every((m) => m.startsWith('claude-')));
    assert.ok(models.includes('claude-sonnet-5-5'));
    assert.deepEqual(models, LLM_MODEL_OPTIONS.filter((m) => m.startsWith('claude-')));
  });

  it('lists nothing when no model of the provider is available', () => {
    assert.deepEqual(rerunModelsFor('anthropic', ['gpt-5', 'gemini-2.5-pro']), []);
  });
});

describe('rerunResponseOf', () => {
  it('puts the text first, then every call with its name, args, id and turn', () => {
    const response = rerunResponseOf(
      { text: 'I tie the file and wait.', functionCalls: [{ id: 'toolu_1', name: 'tie_file', args: { file_id: 'f1' } }, { id: 'toolu_2', name: 'wait', args: { reason: 'r' } }] },
      2,
    );
    assert.deepEqual(JSON.parse(response), [
      { turn: 2, text: 'I tie the file and wait.' },
      { name: 'tie_file', args: { file_id: 'f1' }, id: 'toolu_1', turn: 2 },
      { name: 'wait', args: { reason: 'r' }, id: 'toolu_2', turn: 2 },
    ]);
  });

  it('keeps a text-only answer and an answer with calls only', () => {
    assert.deepEqual(JSON.parse(rerunResponseOf({ text: 'no call' }, 1)), [{ turn: 1, text: 'no call' }]);
    assert.deepEqual(JSON.parse(rerunResponseOf({ functionCalls: [{ name: 'wait', args: {} }] }, 1)), [{ name: 'wait', args: {}, turn: 1 }]);
  });

  it('is an empty list for an answer with no text and no call', () => {
    assert.equal(rerunResponseOf({ text: '  ' }, 1), '[]');
  });
});

// The web reads both sides of the comparison with one parser (web/src/components/callTurns.ts).
describe('rerunResponseOf is read back by the web parser', async () => {
  const { answerItemsOf } = await import('../web/src/components/callTurns.js');

  it('calls and text come back as answer items of their turn', () => {
    const response = rerunResponseOf({ text: 'I wait.', functionCalls: [{ id: 'toolu_1', name: 'wait', args: { reason: 'r' } }] }, 2);
    assert.deepEqual(answerItemsOf(response), [
      { kind: 'text', text: 'I wait.', turn: 2 },
      { kind: 'call', name: 'wait', args: { reason: 'r' }, turn: 2 },
    ]);
  });

  it('a text-only answer is read only when asked for, as the call modal never shows one as tool calls', () => {
    const response = rerunResponseOf({ text: 'no call' }, 1);
    assert.equal(answerItemsOf(response), null);
    assert.deepEqual(answerItemsOf(response, { textOnly: true }), [{ kind: 'text', text: 'no call', turn: 1 }]);
  });

  it('an empty answer is no answer', () => {
    assert.equal(answerItemsOf(rerunResponseOf({}, 1), { textOnly: true }), null);
  });
});

describe('originalAnswerOfTurn — the original answer a comparison is read against', () => {
  const stored = JSON.stringify([
    { name: 'tie_file', args: { fileId: 'f1' }, id: 'toolu_1', result: 'tied' },
    { turn: 2, text: 'Now I write.' },
    { name: 'send_whatsapp_text', args: { text: 'hi' }, id: 'toolu_2', turn: 2, result: 'scheduled' },
    { name: 'wait', args: { reason: 'r' }, id: 'toolu_3', turn: 3 },
  ]);

  it('keeps only the items of the turn, without the tool results', () => {
    assert.deepEqual(JSON.parse(originalAnswerOfTurn(stored, 2)), [
      { turn: 2, text: 'Now I write.' },
      { name: 'send_whatsapp_text', args: { text: 'hi' }, id: 'toolu_2', turn: 2 },
    ]);
  });

  it('an item with no turn belongs to turn 1', () => {
    assert.deepEqual(JSON.parse(originalAnswerOfTurn(stored, 1)), [{ name: 'tie_file', args: { fileId: 'f1' }, id: 'toolu_1' }]);
  });

  it('a turn with no item is an empty list', () => {
    assert.equal(originalAnswerOfTurn(stored, 4), '[]');
  });

  it('an answer that is not a list of items comes back whole, and no answer is empty', () => {
    assert.equal(originalAnswerOfTurn('{"type":"capital_statement"}', 1), '{"type":"capital_statement"}');
    assert.equal(originalAnswerOfTurn('plain text', 1), 'plain text');
    assert.equal(originalAnswerOfTurn('[1,2]', 1), '[1,2]');
    assert.equal(originalAnswerOfTurn(null, 1), '');
  });
});
