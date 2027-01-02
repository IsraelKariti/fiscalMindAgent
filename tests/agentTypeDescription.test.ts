import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// openspec `admin-agent-type-page`: the admin's agent type screen is fed by
// describeAgentType, which reads the lists the planner itself reads.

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

const { describeAgentType } = await import('../src/agents/shared/agentTypeDescription.js');
const { buildSystemPrompt } = await import('../src/agents/declarationOfCapital/prompt.js');
const { profileFor } = await import('../src/agents/shared/collectorProfile.js');
const { ANNUAL_REPORT_TOOL_NAMES } = await import('../src/agents/annualReport/tools/names.js');
const { CAPITAL_TOOL_NAMES } = await import('../src/agents/declarationOfCapital/toolNames.js');
const { COLLECTOR_AGENT_TYPES } = await import('../src/agents/shared/collectorProfile.js');

const NOW = new Date('2026-03-01T10:00:00Z');
const capital = describeAgentType('declaration_of_capital', NOW, '1h')!;
const annual = describeAgentType('annual_report_assistant', NOW, '1h')!;

describe('describeAgentType', () => {
  it('every collector agent type has a description; an unknown type has none', () => {
    for (const id of COLLECTOR_AGENT_TYPES) assert.equal(describeAgentType(id, NOW, '5m')?.agentType, id);
    assert.equal(describeAgentType('no_such_type', NOW, '5m'), undefined);
  });

  it('four system blocks in order, each agent type with its own template', () => {
    for (const d of [capital, annual]) {
      assert.deepEqual(d.systemBlocks.map((b) => b.key), ['template', 'scheduling_contract', 'input_safety', 'calendar']);
      for (const b of d.systemBlocks) assert.ok(b.text.length > 50, b.key);
    }
    assert.equal(capital.systemBlocks[0]!.text, profileFor('declaration_of_capital')!.promptTemplate);
    assert.equal(annual.systemBlocks[0]!.text, profileFor('annual_report_assistant')!.promptTemplate);
    assert.notEqual(capital.systemBlocks[0]!.text, annual.systemBlocks[0]!.text);
  });

  it('the placeholder stays visible, and with the year filled in the joined blocks are the planner system prompt', () => {
    assert.deepEqual(capital.variables.filter((v) => v.group === 'system').map((v) => v.name), ['tax_year']);
    assert.ok(capital.variables[0]!.meaning.length > 10);
    assert.ok(capital.systemBlocks[0]!.text.includes('{{tax_year}}'));
    for (const d of [capital, annual]) {
      const joined = d.systemBlocks.map((b) => b.text).join(d.systemBlockSeparator);
      assert.equal(joined.replaceAll('{{tax_year}}', '2025'), buildSystemPrompt(2025, NOW, profileFor(d.agentType)!));
    }
  });

  // openspec `admin-agent-type-page`, "The screen has a variables tab".
  it('tax_year lists exactly the sections whose file holds it, in template order', () => {
    for (const d of [capital, annual]) {
      const taxYear = d.variables.find((v) => v.name === 'tax_year')!;
      assert.equal(taxYear.group, 'system');
      assert.match(taxYear.changes, /[א-ת]/);
      const sections = d.systemBlocks.flatMap((b) => b.sections);
      assert.deepEqual(taxYear.places, sections.filter((s) => s.text.includes('{{tax_year}}')).map((s) => s.id));
      assert.ok(taxYear.places.length > 0);
    }
    assert.ok(capital.variables.find((v) => v.name === 'tax_year')!.places.includes('goal'));
    assert.equal(annual.variables.find((v) => v.name === 'tax_year')!.places[0], 'opening');
  });

  it('the input group holds the variables of the four block texts, in request order, each with a meaning, a "changes" text and its blocks', () => {
    for (const d of [capital, annual]) {
      const group = d.variables.filter((v) => v.group === 'input');
      assert.deepEqual(group.map((v) => v.name), [
        'due_date',
        'due_distance',
        'client_name',
        'client_id_on_file',
        'marital_status',
        'spouse_on_file',
        'unresolved_count',
        'list_state',
        'accountant_name',
        'client_whatsapp',
        'start_date',
        'now_utc',
        'accountant_timezone',
        'now_local',
        'time_since_last_message',
      ]);
      for (const v of group) {
        assert.match(v.meaning, /[א-ת]/, v.name);
        assert.match(v.changes, /[א-ת]/, v.name);
      }
      const places = Object.fromEntries(group.map((v) => [v.name, v.places]));
      // A name two texts hold is one variable with both blocks, in request order.
      assert.deepEqual(places.client_name, ['client_identity', 'run_context']);
      assert.deepEqual(places.spouse_on_file, ['client_identity']);
      assert.deepEqual(places.list_state, ['intake_status']);
      assert.deepEqual(places.due_distance, ['collection_deadline']);
      assert.deepEqual(places.now_utc, ['run_context']);
      // The system group comes first.
      assert.deepEqual(d.variables.map((v) => v.group), [...d.variables.filter((v) => v.group === 'system').map(() => 'system'), ...group.map(() => 'input')]);
    }
  });

  it('a variable with a closed set of texts carries them as the model receives them', () => {
    const values = (name: string) => capital.variables.find((v) => v.name === name)!.values;
    assert.deepEqual(values('client_id_on_file'), ['yes', 'no']);
    // The two CRM card texts are the ones of a type whose clients fill no questionnaire (openspec `capital-declaration-formless`).
    assert.deepEqual(values('marital_status'), ['married (questionnaire)', 'not married (questionnaire)', 'married (CRM card)', 'not married (CRM card)', 'unknown']);
    assert.deepEqual(values('due_distance'), ['<N> day(s) from now', 'TODAY', '<N> day(s) OVERDUE']);
    assert.equal(values('list_state')!.length, 4);
    assert.equal(values('list_state')![0], 'שאלות קבועות שטרם נענו (מקטע INTAKE QUESTIONS AND ANSWERS): <N> — עדיין אין להשלים את היעד.');
    assert.equal(values('spouse_on_file')![0], 'none on file');
    for (const name of ['client_name', 'unresolved_count', 'due_date', 'now_utc']) assert.equal(values(name), undefined, name);
  });

  it('the four input blocks with a static format carry a text: the file text with the variables unfilled', () => {
    for (const d of [capital, annual]) {
      const withText = d.inputBlocks.filter((b) => b.text !== undefined || b.id !== undefined);
      assert.deepEqual(withText.map((b) => [b.name, b.id]), [
        ['COLLECTION DEADLINE', 'collection_deadline'],
        ['CLIENT IDENTITY', 'client_identity'],
        ['INTAKE STATUS', 'intake_status'],
        ['RUN CONTEXT', 'run_context'],
      ]);
      const text = (id: string) => withText.find((b) => b.id === id)!.text!;
      assert.equal(text('client_identity'), 'Client: {{client_name}} (national id on file: {{client_id_on_file}})\nMarital status: {{marital_status}}\nSpouse on file: {{spouse_on_file}}');
      assert.equal(text('intake_status'), 'שאלות בירור פתוחות (status: unresolved): {{unresolved_count}}\n{{list_state}}');
      assert.equal(text('collection_deadline'), 'All documents should be collected by: {{due_date}} ({{due_distance}})');
      assert.ok(text('run_context').includes('הלקוח: {{client_name}} (WhatsApp: {{client_whatsapp}})'));
      assert.equal(text('run_context').split('\n').length, 6);
      // The address of a block cannot be taken for a section of the instructions.
      for (const b of withText) assert.ok(!d.systemBlocks.some((block) => block.sections.some((s) => s.id === b.id)), b.id);
    }
  });

  it('every block lists its sections: the template one per file, each other block itself', () => {
    for (const d of [capital, annual]) {
      const [template, ...others] = d.systemBlocks;
      assert.equal(template!.sections.map((s) => s.text).join('\n\n'), template!.text);
      assert.deepEqual(template!.sections.map((s) => s.id), profileFor(d.agentType)!.promptSections.map((s) => s.id));
      assert.equal(template!.sections[0]!.id, 'opening');
      assert.equal(template!.sections[0]!.title, '');
      assert.equal(template!.sections.find((s) => s.id === 'goal')!.title, 'מטרה');
      // A block the type words itself is named by its own file (openspec `weekly-reminder`).
      const own: Record<string, string> = d === annual ? { scheduling_contract: 'reply_contract', calendar: 'reminder_calendar' } : {};
      for (const b of others) assert.deepEqual(b.sections, [{ id: own[b.key] ?? b.key, title: '', text: b.text }]);
      const ids = d.systemBlocks.flatMap((b) => b.sections.map((s) => s.id));
      assert.equal(new Set(ids).size, ids.length);
    }
    assert.equal(capital.systemBlocks[0]!.sections.length, 20);
    assert.equal(annual.systemBlocks[0]!.sections.length, 19);
    assert.equal(capital.systemBlocks[0]!.sections.find((s) => s.id === 'send_at')!.title, 'קביעת `send_at`');
    assert.ok(!annual.systemBlocks[0]!.sections.some((s) => s.id === 'send_at'));
    assert.equal(capital.systemBlocks[0]!.sections.find((s) => s.id === 'action_1_clarify')!.title, 'פעולה 1: בירור');
    assert.equal(annual.systemBlocks[0]!.sections.find((s) => s.id === 'intake_questions')!.title, 'השאלון הקבוע');
  });

  it('the input-safety block of the annual report names INTAKE QUESTIONS AND ANSWERS; the capital one does not', () => {
    const safety = (d: typeof capital) => d.systemBlocks.find((b) => b.key === 'input_safety')!.text;
    assert.ok(safety(annual).includes('INTAKE QUESTIONS AND ANSWERS'));
    assert.ok(!safety(capital).includes('INTAKE QUESTIONS AND ANSWERS'));
  });

  it('the input sections follow the planner order and differ per agent type', () => {
    const names = (d: typeof capital) => d.inputBlocks.map((s) => s.name);
    assert.deepEqual(names(capital).slice(0, 2), ['SUBMITTED QUESTIONNAIRE', 'DOCUMENT TYPE REQUIREMENTS']);
    assert.equal(names(capital).at(-2), 'RUN CONTEXT');
    assert.ok(names(capital).at(-1)!.startsWith('MESSAGE THREAD - NEW MESSAGES'));
    // openspec `deadline-before-earlier-messages`: the deadline stands between the type requirements and the earlier messages.
    assert.deepEqual(names(capital).slice(2, 5).map((n) => n.split(' (')[0]), ['WHATSAPP TEMPLATES', 'COLLECTION DEADLINE', 'MESSAGE THREAD - EARLIER MESSAGES']);
    assert.deepEqual(names(annual).slice(0, 4).map((n) => n.split(' (')[0]), ['DOCUMENT TYPE REQUIREMENTS', 'WHATSAPP TEMPLATES', 'COLLECTION DEADLINE', 'MESSAGE THREAD - EARLIER MESSAGES']);
    assert.equal(capital.inputBlocks.find((s) => s.name === 'COLLECTION DEADLINE')!.group, 'daily');
    assert.equal(capital.inputBlocks.filter((s) => s.group === 'stable').at(-1)!.name, 'QUESTIONS TO THE TEAM');
    assert.ok(!names(capital).includes('INTAKE QUESTIONS AND ANSWERS'));
    assert.ok(names(annual).includes('INTAKE QUESTIONS AND ANSWERS') && !names(annual).includes('SUBMITTED QUESTIONNAIRE'));
    // The block that is not always sent: it says when it is (openspec `verification-reply`).
    for (const d of [capital, annual]) {
      assert.ok(!names(d).some((n) => n.startsWith('UNSENT DRAFTS')));
      const results = d.inputBlocks.find((s) => s.name === 'FILE CONTENT VERIFICATION RESULTS')!;
      assert.equal(results.group, 'volatile');
      assert.match(results.presentWhen, /אחרי ההודעה האחרונה שנמסרה ללקוח/);
      assert.match(results.presentWhen, /עד שהודעה נמסרת/);
    }
    // Hebrew only: the admin screen shows these texts as they are.
    for (const b of [...capital.inputBlocks, ...annual.inputBlocks]) assert.match(b.holds + b.presentWhen, /[א-ת]/, b.name);
  });

  it('the cache marks: the end of the instructions, the earlier messages, the last stable block with the lifetime the admin set, and the new messages always for 5 minutes', () => {
    for (const d of [capital, annual]) {
      assert.deepEqual(d.systemBlocks.filter((b) => b.cacheMark).map((b) => [b.key, b.cacheMark]), [['calendar', '1h']]);
      assert.deepEqual(
        d.inputBlocks.filter((b) => b.cacheMark).map((b) => [b.name.split(' (')[0], b.cacheMark]),
        [
          ['MESSAGE THREAD - EARLIER MESSAGES', '1h'],
          ['QUESTIONS TO THE TEAM', '1h'],
          ['MESSAGE THREAD - NEW MESSAGES', '5m'],
        ],
      );
    }
  });

  it('the tools differ per agent type, and the ending tools are marked', () => {
    const toolNames = (d: typeof capital) => d.tools.map((t) => t.name as string);
    assert.deepEqual(toolNames(annual), Object.keys(ANNUAL_REPORT_TOOL_NAMES));
    assert.deepEqual(toolNames(capital), Object.keys(CAPITAL_TOOL_NAMES));
    assert.equal(toolNames(capital).includes('record_property_purchase_cost_stated_by_client'), true);
    assert.equal(toolNames(annual).some((name) => /cost|vehicle/.test(name)), false);
    const ending = (d: typeof capital) => d.tools.filter((t) => t.terminal).map((t) => t.name).sort();
    assert.deepEqual(ending(capital), Object.keys(CAPITAL_TOOL_NAMES).slice(0, 5).sort());
    assert.deepEqual(ending(annual), Object.keys(ANNUAL_REPORT_TOOL_NAMES).slice(0, 6).sort());
  });

  it('the capital declaration settles its list from the questionnaire; the annual report asks questions', () => {
    assert.equal(capital.intake, 'form');
    assert.deepEqual(capital.questions, []);
    assert.equal(annual.intake, 'questions');
    assert.ok(annual.questions.length > 0 && annual.questions.every((q) => q.key && q.textHe));
    assert.ok(capital.documentTypes.length > 0 && capital.documentTypes.every((t) => t.key && t.name));
    assert.ok(annual.documentTypes.every((t) => t.key.startsWith('ar_')));
  });

  it('only the earlier messages are sent as one block per message', () => {
    for (const d of [capital, annual]) {
      assert.deepEqual(d.inputBlocks.filter((b) => b.oneBlockPer).map((b) => [b.name.split(' (')[0], b.oneBlockPer]), [['MESSAGE THREAD - EARLIER MESSAGES', 'message']]);
    }
  });

  it('each list sits in the input block that carries it, before the new messages', () => {
    const blocksWith = (d: typeof capital, list: string) => d.inputBlocks.filter((b) => b.list === list).map((b) => b.name);
    for (const d of [capital, annual]) assert.deepEqual(blocksWith(d, 'documentTypes'), ['DOCUMENT TYPE REQUIREMENTS']);
    assert.deepEqual(blocksWith(annual, 'questions'), ['INTAKE QUESTIONS AND ANSWERS']);
    assert.deepEqual(blocksWith(capital, 'questions'), []);
    for (const d of [capital, annual]) {
      const last = d.inputBlocks.length - 1;
      assert.ok(d.inputBlocks[last]!.name.startsWith('MESSAGE THREAD - NEW MESSAGES'));
      assert.equal(d.inputBlocks[last]!.list, undefined);
      assert.ok(d.inputBlocks.every((b, i) => !b.list || i < last));
    }
  });
});
