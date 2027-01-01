import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// openspec `admin-agent-type-page`, "The screen has a code checks tab": what
// GET /api/admin/agent-types/:agentType/checks answers for each agent type.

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

const { describeAgentTypeChecks } = await import('../src/agents/shared/agentTypeChecks.js');
const { CODE_CHECKS } = await import('../src/agents/shared/codeChecks.js');
const { CAPITAL_TOOLS } = await import('../src/agents/declarationOfCapital/capitalTools.js');
const { ANNUAL_REPORT_TOOLS } = await import('../src/agents/annualReport/tools/index.js');

const capital = describeAgentTypeChecks('declaration_of_capital');
const annual = describeAgentTypeChecks('annual_report_assistant');
const groupOf = (d: typeof capital, stage: string) => d.groups.find((g) => g.stage === stage)!;
const checkOf = (d: typeof capital, id: string) => d.groups.flatMap((g) => g.checks).find((c) => c.id === id);

describe('describeAgentTypeChecks', () => {
  it('one group per stage the agent type runs, in the order of the stages tab, each with its gate', () => {
    assert.deepEqual(
      capital.groups.map((g) => [g.stage, g.gate]),
      [
        ['injection_detection_llm', 'validate_injection_scan'],
        ['questionnaire_schema_mapping', 'validate_form_resolutions'],
        ['planner', 'validate_message'],
        ['message_judge', 'validate_message_judge'],
        ['page_orientation', 'validate_page_orientation'],
        ['file_splitting', 'validate_file_split'],
        ['file_classification', 'validate_classification'],
        ['file_content_extraction', 'verify_extraction'],
      ],
    );
    // The annual report agent does not run the questionnaire mapping stage.
    assert.deepEqual(
      annual.groups.map((g) => g.stage),
      ['injection_detection_llm', 'planner', 'message_judge', 'page_orientation', 'file_splitting', 'file_classification', 'file_content_extraction'],
    );
    for (const g of [...capital.groups, ...annual.groups]) {
      assert.match(g.stageName, /[\u0590-\u05FF]/, g.stage);
      assert.ok(g.checks.length > 0, `${g.stage} has checks`);
    }
  });

  it('every check of the list is on the tab of at least one agent type, and once per type at most', () => {
    const shown = new Set([...capital.groups, ...annual.groups].flatMap((g) => g.checks.map((c) => c.id)));
    assert.deepEqual(
      CODE_CHECKS.map((c) => c.id).filter((id) => !shown.has(id)),
      [],
    );
    for (const d of [capital, annual]) {
      const ids = d.groups.flatMap((g) => g.checks.map((c) => c.id));
      assert.equal(new Set(ids).size, ids.length, `${d.agentType}: an id is listed twice`);
    }
  });

  it('a planner check names its tools by the names the agent type offers them under', () => {
    const capitalNames = new Set<string>(CAPITAL_TOOLS.map((t) => t.name));
    const annualNames = new Set<string>(ANNUAL_REPORT_TOOLS.map((t) => t.name));
    for (const c of groupOf(capital, 'planner').checks) for (const t of c.tools) assert.ok(capitalNames.has(t), `${c.id}: ${t}`);
    for (const c of groupOf(annual, 'planner').checks) for (const t of c.tools) assert.ok(annualNames.has(t), `${c.id}: ${t}`);
    assert.deepEqual(checkOf(capital, 'set_company_in_quote')!.tools, ['set_managing_company_of_document']);
    assert.deepEqual(checkOf(annual, 'set_company_in_quote')!.tools, ['set_managing_company_of_document']);
    // The tools of the group are the tools of the type that a check names, in the order they are offered.
    const order = ANNUAL_REPORT_TOOLS.map((t) => t.name as string);
    const tools = groupOf(annual, 'planner').tools;
    assert.deepEqual(tools, order.filter((t) => tools.includes(t)));
    assert.ok(tools.includes('record_client_answer_to_intake_question'));
    assert.ok(!groupOf(capital, 'planner').tools.includes('record_answer'));
    // Only the planner group has tools.
    for (const g of capital.groups) if (g.stage !== 'planner') assert.deepEqual(g.tools, [], g.stage);
  });

  it('a check of one agent type is not on the tab of the other', () => {
    assert.ok(checkOf(capital, 'stated_cost_amount_in_quote'));
    assert.equal(checkOf(annual, 'stated_cost_amount_in_quote'), undefined);
    assert.equal(checkOf(annual, 'stated_vehicle_facts_in_quote'), undefined);
    assert.ok(checkOf(annual, 'annual_document_id_on_list'));
    assert.equal(checkOf(capital, 'annual_document_id_on_list'), undefined);
    assert.ok(checkOf(annual, 'ending_call_is_alone'));
    assert.equal(checkOf(capital, 'ending_call_is_alone'), undefined);
    assert.equal(checkOf(annual, 'form_quote_in_answers'), undefined);
  });

  it('the planner group: the checks of the whole turn first, then tool by tool in the order the tools are offered', () => {
    const checks = groupOf(capital, 'planner').checks;
    const order = CAPITAL_TOOLS.map((t) => t.name as string);
    const firstTool = checks.map((c) => (c.tools.length === 0 ? -1 : Math.min(...c.tools.map((t) => order.indexOf(t)))));
    assert.deepEqual(firstTool, [...firstTool].sort((a, b) => a - b));
    assert.equal(checks[0]!.id, 'tool_is_offered');
  });

  it('a card carries the code of its file, the outcome, who reads the text and the trace key', () => {
    const inQuote = checkOf(capital, 'set_company_in_quote')!;
    assert.equal(inQuote.file, 'src/agents/declarationOfCapital/checks/planner/setCompanyInQuote.ts');
    assert.equal(inQuote.fn, 'setCompanyInQuote');
    assert.match(inQuote.code, /export function setCompanyInQuote\(/);
    assert.match(inQuote.code, /the company is empty — give the company as the client named it/);
    assert.match(inQuote.code, /is not written in the quote — quote the client's words that name it/);
    assert.equal(inQuote.outcome.key, 'refuse_call');
    assert.equal(inQuote.reader.key, 'model');
    assert.equal(inQuote.traceKey, 'set_company_in_quote');
    assert.match(inQuote.outcome.label, /[\u0590-\u05FF]/);
    assert.match(inQuote.reader.label, /[\u0590-\u05FF]/);

    assert.equal(checkOf(capital, 'set_company_recognised')!.outcome.key, 'info_only');
    assert.equal(checkOf(capital, 'evidence_quote_in_message')!.traceKey, 'business_rules');
    assert.equal(checkOf(capital, 'extraction_legible')!.traceKey, 'legible');
    assert.equal(checkOf(capital, 'extraction_legible')!.reader.key, 'planner_and_client');
    assert.equal(checkOf(capital, 'extraction_no_attack_text')!.traceKey, null);
    assert.equal(checkOf(capital, 'matched_id_known')!.reader.key, 'trace');
    assert.equal(checkOf(capital, 'tie_companies_agree')!.reader.key, 'model');
    assert.equal(checkOf(capital, 'ending')!.reader.key, 'trace');
  });
});
