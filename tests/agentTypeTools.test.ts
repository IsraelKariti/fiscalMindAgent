import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

// openspec `admin-agent-type-page`, "The screen has a tools tab": what
// GET /api/admin/agent-types/:agentType/tools answers for each agent type, and
// that the tab changed no request.

for (const [key, value] of Object.entries({
  DATABASE_URL: 'postgres://test',
  REDIS_URL: 'redis://test',
  GEMINI_API_KEY: 'test',
  ANTHROPIC_API_KEY: 'test',
  OPENAI_API_KEY: 'test',
  SECRET_ENC_KEY: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  RESEND_API_KEY: 'test',
})) {
  process.env[key] ??= value;
}
process.env.ACCOUNTANT_TIMEZONE = 'Asia/Jerusalem';

const { toolJsonSchemas } = await import('../src/agents/declarationOfCapital/decisionTools.js');
const { profileFor } = await import('../src/agents/shared/collectorProfile.js');

/**
 * The tools of each agent type as a provider receives them, hashed on the code
 * as it was before the tools tab (2026-12-23); the capital declaration's since
 * its tools got long names and the decision tool says "in the same turn" (2026-12-24). The tools are the first part of
 * every planner request and the provider caches them: a changed character
 * changes every request. When a tool is changed on purpose, print the new hash
 * and replace the constant in the same commit.
 */
const TOOLS_AS_SENT: Record<string, string> = {
  declaration_of_capital: 'f2b925fa07b44962d43d641340c07d2863f1c106fcd22349dc2dcd9a8f796d54',
  annual_report_assistant: '9fb6101768db0a0fcdb8094348999fc790ae7285d78a0015a44296e7de048366',
  // The formless capital declaration agent sends the capital declaration's tool list with its own description of the
  // vehicle tool, which names no questionnaire (openspec `capital-declaration-formless`, 2027-01-02).
  capital_declaration_formless: '4c713cde33b3a4905d0aaee87ad0de54cf3f803713f9f1813885d76054f85b9b',
};

describe('the tools as the request carries them', () => {
  it('the names, the descriptions, the parameters and the order did not change', () => {
    for (const [agentType, expected] of Object.entries(TOOLS_AS_SENT)) {
      const json = JSON.stringify(toolJsonSchemas(profileFor(agentType)!.tools));
      assert.equal(createHash('sha256').update(json).digest('hex'), expected, agentType);
    }
  });

  it('the Hebrew line of a tool is never part of the request', () => {
    for (const agentType of Object.keys(TOOLS_AS_SENT)) {
      const tools = profileFor(agentType)!.tools;
      for (const tool of tools) assert.match(tool.doesHe, /[\u0590-\u05FF]/, tool.name);
      for (const sent of toolJsonSchemas(tools)) assert.deepEqual(Object.keys(sent).sort(), ['description', 'name', 'parameters'], sent.name);
      assert.ok(!JSON.stringify(toolJsonSchemas(tools)).includes('doesHe'), agentType);
    }
  });
});

const { describeAgentTypeTools, textNamesTool } = await import('../src/agents/shared/agentTypeTools.js');
const { describeAgentType } = await import('../src/agents/shared/agentTypeDescription.js');
const { describeAgentTypeChecks } = await import('../src/agents/shared/agentTypeChecks.js');

const NOW = new Date('2026-03-01T10:00:00Z');
const capital = describeAgentTypeTools('declaration_of_capital', NOW)!;
const annual = describeAgentTypeTools('annual_report_assistant', NOW)!;
const toolOf = (d: typeof capital, name: string) => d.tools.find((t) => t.name === name)!;

describe('describeAgentTypeTools', () => {
  it('one entry per tool of the agent type, in the order of the prompt tab; an unknown type has none', () => {
    assert.equal(capital.tools.length, 15);
    assert.equal(annual.tools.length, 18);
    for (const d of [capital, annual]) {
      const sent = describeAgentType(d.agentType, NOW, '1h')!.tools;
      assert.deepEqual(
        d.tools.map((t) => [t.name, t.description, t.parameters, t.terminal]),
        sent.map((t) => [t.name, t.description, t.parameters, t.terminal]),
      );
    }
    assert.equal(capital.tools[0]!.name, 'send_free_text_whatsapp_message_to_client');
    assert.equal(capital.tools.at(-1)!.name, 'run_website_download_step');
    assert.ok(toolOf(annual, 'set_managing_company_of_document'));
    assert.equal(annual.tools.find((t) => /cost|vehicle/.test(t.name)), undefined);
    assert.equal(describeAgentTypeTools('no_such_type', NOW), undefined);
  });

  it('every tool has a Hebrew line, and the ending tools are marked', () => {
    for (const d of [capital, annual]) for (const t of d.tools) assert.match(t.does, /[\u0590-\u05FF]/, t.name);
    const ending = (d: typeof capital) => d.tools.filter((t) => t.terminal).map((t) => t.name);
    assert.deepEqual(ending(capital), [
      'send_free_text_whatsapp_message_to_client',
      'send_approved_whatsapp_template_to_client',
      'finish_collection_because_everything_is_settled',
      'stop_collection_because_client_declined',
      'end_run_without_sending_a_message',
    ]);
    assert.equal(ending(annual).length, 6);
    assert.equal(toolOf(capital, 'attach_received_file_to_required_document').terminal, false);
  });

  it('the checks of a tool are the checks the code checks tab shows for it, and no check of the whole turn', () => {
    const ids = toolOf(capital, 'set_managing_company_of_document').checks.map((c) => c.id);
    for (const id of ['set_company_row_allows', 'set_company_in_quote', 'evidence_quote_in_message']) assert.ok(ids.includes(id), id);
    for (const d of [capital, annual]) {
      const planner = describeAgentTypeChecks(d.agentType).groups.find((g) => g.stage === 'planner')!;
      const wholeTurn = new Set(planner.checks.filter((c) => c.tools.length === 0).map((c) => c.id));
      assert.ok(wholeTurn.size > 0, 'the planner has checks of the whole turn');
      for (const t of d.tools) {
        assert.deepEqual(
          t.checks,
          planner.checks.filter((c) => c.tools.includes(t.name)).map((c) => ({ id: c.id, name: c.name })),
          t.name,
        );
        for (const c of t.checks) assert.ok(!wholeTurn.has(c.id), `${t.name}: ${c.id}`);
      }
    }
    assert.ok(toolOf(annual, 'set_managing_company_of_document').checks.length > 0);
  });

  it('the places of a tool are the texts that write its name between backticks, in send order', () => {
    for (const d of [capital, annual]) {
      const description = describeAgentType(d.agentType, NOW, '1h')!;
      const texts = new Map<string, string>([
        ...description.systemBlocks.flatMap((b) => b.sections.map((s) => [s.id, s.text] as [string, string])),
        ...description.inputBlocks.flatMap((b) => (b.id && b.text !== undefined ? [[b.id, b.text] as [string, string]] : [])),
      ]);
      const order = [...texts.keys()];
      for (const t of d.tools) {
        for (const id of t.places) assert.ok(texts.get(id)!.includes(`\`${t.name}\``), `${t.name} in ${id}`);
        assert.deepEqual(
          t.places,
          order.filter((id) => texts.get(id)!.includes(`\`${t.name}\``)),
          t.name,
        );
      }
    }
    assert.deepEqual(toolOf(capital, 'set_managing_company_of_document').places, ['proven_facts', 'action_1b_update_list']);
    assert.ok(toolOf(capital, 'end_run_without_sending_a_message').places.length > 0);
  });

  it('a card names the shared tool when the agent type offers it under another name', () => {
    // openspec `admin-agent-type-page`, "The tools tab names a tool as the model is offered it".
    assert.equal(toolOf(capital, 'decide_if_document_type_is_required').sharedName, 'set_required');
    assert.equal(toolOf(annual, 'mark_document_type_as_not_required').sharedName, 'set_required');
    assert.equal(capital.tools.every((t) => t.sharedName !== null && t.sharedName !== t.name), true);
    // The three reminder tools of the annual report carry their shared names.
    assert.equal(toolOf(annual, 'create_future_reminder').sharedName, null);
    assert.equal(capital.tools.find((t) => t.name === 'set_required'), undefined);
  });

  it('a plain word that is also a tool name is not a place', () => {
    assert.equal(textNamesTool('The client can wait for the office.', 'wait'), false);
    assert.equal(textNamesTool('End the run with `wait`.', 'wait'), true);
    assert.equal(textNamesTool('Call `set_required_now`.', 'set_required'), false);
  });
});
