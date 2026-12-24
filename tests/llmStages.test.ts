import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { describeLlmStagesStatic, undocumentedPurposes } from '../src/llm/llmStages.js';
import { LLM_CALL_PURPOSES } from '../src/llm/modelCatalog.js';

test('every LLM purpose is documented as a stage', () => {
  assert.deepEqual(undocumentedPurposes(), []);
  const stages = describeLlmStagesStatic();
  assert.deepEqual(
    stages.map((s) => s.purpose).sort(),
    [...LLM_CALL_PURPOSES].sort(),
  );
});

test('each stage carries a real prompt, a query layout, a gate and a non-empty schema or tool set', () => {
  for (const s of describeLlmStagesStatic()) {
    assert.ok(s.prompts.length >= 1, s.purpose);
    for (const p of s.prompts) assert.ok(p.systemPrompt.length > 100, `${s.purpose}: ${p.variant}`);
    assert.ok(s.query.length >= 1, s.purpose);
    assert.match(s.gate, /^(validate|verify)_/, s.purpose);
    assert.equal(typeof s.temperature, 'number', s.purpose);
    if (s.tools) {
      // A tool-call stage (openspec `planner-answer-tools`): every tool with a flat object schema, and no form schema beside it.
      assert.equal(s.schema, undefined, s.purpose);
      assert.ok(s.tools.length > 0, s.purpose);
      for (const tool of s.tools) assert.equal((tool.parameters as { type?: string }).type, 'object', `${s.purpose}: ${tool.name}`);
    } else {
      assert.ok(s.schema && Object.keys(s.schema).length > 0, s.purpose);
      assert.equal((s.schema as { type?: string }).type, 'object', s.purpose);
    }
  }
});

test('the planner stage lists its tools, the terminal tools first, and the loop rule', () => {
  const planner = describeLlmStagesStatic().find((s) => s.purpose === 'planner');
  assert.ok(planner?.tools);
  assert.equal(planner.tools[0]!.name, 'send_free_text_whatsapp_message_to_client');
  assert.ok(!planner.tools.some((t) => t.name === 'conclude'));
  assert.ok(planner.tools.some((t) => t.name === 'finish_collection_because_everything_is_settled') && planner.tools.some((t) => t.name === 'stop_collection_because_client_declined'));
  // The declaration of capital offers its tools under long names since 2026-12-24 (openspec `planner-answer-tools`).
  assert.ok(!planner.tools.some((t) => t.name === 'set_required'));
  // The stages page documents the one fixed list every request carries (openspec `planner-static-tool-list`).
  assert.equal(planner.tools.length, 15);
  assert.equal(planner.tools.at(-1)!.name, 'run_website_download_step');
  // The loop rule every provider follows (openspec `planner-answer-tools`), shown on the stages page.
  assert.deepEqual(planner.continuation, {
    terminalTools: [
      'send_free_text_whatsapp_message_to_client',
      'send_approved_whatsapp_template_to_client',
      'finish_collection_because_everything_is_settled',
      'stop_collection_because_client_declined',
      'end_run_without_sending_a_message',
    ],
    maxTurns: 12,
  });
  // The annual report agent shows its own names, ending tools and step limit (openspec `annual-report-planner-tools`).
  const annual = planner.prompts[1]!;
  assert.deepEqual(annual.continuation, {
    terminalTools: [
      'send_free_text_whatsapp_message_to_client',
      'send_approved_whatsapp_template_to_client',
      'ask_next_questionnaire_question',
      'finish_collection_because_everything_is_settled',
      'stop_collection_because_client_declined',
      'end_run_without_sending_a_message',
    ],
    maxTurns: 60,
  });
  assert.equal(annual.tools!.length, 18);
});

test('the planner prompt carries the untrusted-data doctrine (token named by position, never embedded), names the platform sections as trusted, and asks for no injection verdict', () => {
  const planner = describeLlmStagesStatic().find((s) => s.purpose === 'planner');
  assert.ok(planner);
  const prompt = planner.prompts[0]!.systemPrompt;
  // openspec planner-prompt-caching: the system prompt is identical across calls, so no token and no per-call placeholder.
  assert.ok(!prompt.includes('{{token}}'));
  assert.match(prompt, /בשורה הראשונה של הקלט/);
  assert.ok(!prompt.includes('suspected_injection'));
  assert.match(prompt, /המקטעים [^\n]*RUN CONTEXT[^\n]*WEBSITE DOWNLOADS[^\n]*נכתבו על ידי המערכת/);
  assert.deepEqual(planner.placeholders, ['tax_year']);
  // openspec cache-submitted-questionnaire: the questionnaire (when submitted) opens the input, then the earlier conversation.
  const body = planner.query[0]!.parts[0]!.body;
  assert.ok(body.startsWith('--- SUBMITTED QUESTIONNAIRE [{{token}}] ---'));
  assert.ok(body.indexOf('--- SUBMITTED QUESTIONNAIRE') < body.indexOf('--- MESSAGE THREAD - EARLIER MESSAGES (chronological) [{{token}}] ---'));
  assert.equal(body.split('--- SUBMITTED QUESTIONNAIRE').length, 2);
});
