import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';

// openspec `capital-declaration-formless`: a third collector agent type. It is
// the declaration of capital with no form: the same catalog, tools and checks,
// its own instructions, and a list the planner settles by asking the client in
// the conversation. Nothing here calls a model.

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

const { profileFor, isCollectorType, llmStagesOfAgentType, clientFillsForm } = await import('../src/agents/shared/collectorProfile.js');
const { CAPITAL_DOCUMENT_CATALOG, catalogSeedRows } = await import('../src/agents/declarationOfCapital/catalog.js');
const { CAPITAL_TOOLS } = await import('../src/agents/declarationOfCapital/capitalTools.js');
const { CAPITAL_PROMPT_SECTIONS } = await import('../src/agents/declarationOfCapital/prompt/index.js');
const { FORMLESS_OWN_BLOCK_IDS, FORMLESS_OWN_SECTION_IDS, FORMLESS_PROMPT_SECTION_IDS } = await import('../src/agents/capitalDeclarationFormless/prompt/index.js');
const { buildSystemPrompt, platformSectionNames, plannerInputSectionsFor, QUESTIONNAIRE_SECTION, TYPE_REQUIREMENTS_SECTION } = await import('../src/agents/declarationOfCapital/prompt.js');
const { toolJsonSchemas } = await import('../src/agents/declarationOfCapital/decisionTools.js');
const { promptSectionTitle } = await import('../src/agents/shared/promptFile.js');
const { templatesOfProfile, splitTemplatesByPurpose, missingTemplateReason } = await import('../src/agents/declarationOfCapital/templatePurpose.js');
const { formItemOfRow } = await import('../src/agents/declarationOfCapital/formItemOfRow.js');
const { testClientFormAnswers } = await import('../src/agents/declarationOfCapital/testClientSchema.js');
const { keepsOnlyCapitalFilesFor } = await import('../src/agents/declarationOfCapital/documentFetch/keepCapitalDeclarationFiles.js');
const { describeAgentTypeChecks } = await import('../src/agents/shared/agentTypeChecks.js');
const { COLLECTOR_AGENT_TYPES } = await import('../src/agents/collectorTypes.js');
const { LLM_CALL_PURPOSES } = await import('../src/llm/modelCatalog.js');
const { describeAgentType } = await import('../src/agents/shared/agentTypeDescription.js');
const { describeAgentTypeDocuments } = await import('../src/agents/shared/agentTypeDocuments.js');
const { describeAgentTypeStagesStatic } = await import('../src/agents/shared/agentTypeStages.js');
const { describeAgentTypeTools } = await import('../src/agents/shared/agentTypeTools.js');
const { loadStage, playCapitalCase } = await import('../evals/stages.js');
type WaTemplateRow = import('../src/db/types.js').WaTemplateRow;
type ToolCall = import('../src/agents/declarationOfCapital/decisionTools.js').ToolCall;

const TYPE = 'capital_declaration_formless';
const CAPITAL = profileFor('declaration_of_capital')!;
const ANNUAL = profileFor('annual_report_assistant')!;
const FORMLESS = profileFor(TYPE)!;
const NOW = new Date('2026-03-01T10:00:00Z');

describe('the formless capital declaration agent type', () => {
  it('is registered as a third collector type, beside the two others', () => {
    // The registry itself (src/agents/registry.ts) loads the queues, so the database tests check it (tests/agentTypeModelsDb.test.ts).
    assert.deepEqual([...COLLECTOR_AGENT_TYPES], ['declaration_of_capital', 'annual_report_assistant', TYPE]);
    assert.equal(isCollectorType(TYPE), true);
    assert.equal(FORMLESS.agentType, TYPE);
  });

  it('is the capital declaration profile with no form: the same catalog and tools, the planner asks in the conversation', () => {
    assert.equal(FORMLESS.intake, 'conversation');
    assert.deepEqual(FORMLESS.questions, []);
    assert.equal(FORMLESS.catalog, CAPITAL_DOCUMENT_CATALOG);
    // The capital declaration's tools: the same fifteen, by the same names and in the same order (tests/formlessModelTexts.test.ts holds the rest).
    assert.deepEqual(FORMLESS.tools.map((t) => t.name), CAPITAL_TOOLS.map((t) => t.name));
    assert.equal(FORMLESS.stepRunner, CAPITAL.stepRunner);
    assert.equal(FORMLESS.maxSteps, CAPITAL.maxSteps);
    assert.equal(FORMLESS.followUps, 'planner');
    assert.deepEqual(FORMLESS.features, CAPITAL.features);
    assert.equal(FORMLESS.forWorkHe(2025), 'להצהרת ההון');
    assert.equal(FORMLESS.yearContextHe, CAPITAL.yearContextHe);
    assert.equal(FORMLESS.dateRuleHe, CAPITAL.dateRuleHe);
    assert.equal(FORMLESS.fetchTypeKey('study_fund'), 'study_fund');
    // One block of the system instructions is the type's own: the input-safety rule.
    assert.deepEqual(Object.keys(FORMLESS.ownBlocks ?? {}), ['input_safety']);
  });

  it('what a type collects for: both capital declaration types, not the annual report', () => {
    assert.equal(CAPITAL.work, 'capital_declaration');
    assert.equal(FORMLESS.work, 'capital_declaration');
    assert.equal(ANNUAL.work, 'annual_report');
    // A download site that keeps only capital declaration files: the rule follows the work, not the type id.
    const site = { keepsOnlyCapitalDeclarationFiles: true };
    assert.equal(keepsOnlyCapitalFilesFor(site, CAPITAL), true);
    assert.equal(keepsOnlyCapitalFilesFor(site, FORMLESS), true);
    assert.equal(keepsOnlyCapitalFilesFor(site, ANNUAL), false);
    assert.equal(keepsOnlyCapitalFilesFor({}, FORMLESS), false);
  });

  it('a new client starts with the seventeen capital declaration lines, the year rendered', () => {
    const rows = catalogSeedRows(2025, FORMLESS.catalog);
    assert.equal(rows.length, 17);
    assert.deepEqual(rows, catalogSeedRows(2025, CAPITAL.catalog));
    assert.ok(rows.some((r) => r.name.includes('31.12.2025')));
    assert.ok(rows.every((r) => !r.name.includes('{{')));
  });
});

describe('no form anywhere', () => {
  it('only a client of the capital declaration type fills a form', () => {
    assert.equal(clientFillsForm('declaration_of_capital'), true);
    assert.equal(clientFillsForm('annual_report_assistant'), false);
    assert.equal(clientFillsForm(TYPE), false);
    // An unknown type counts as the declaration of capital, as before.
    assert.equal(clientFillsForm('tax_deadlines'), true);
    assert.equal(clientFillsForm(null), true);
  });

  it('the kickoff reads no form item for the type, also when the row links one, and warns about no missing link', () => {
    const linked = ['9001', '9002'];
    assert.deepEqual(formItemOfRow('declaration_of_capital', linked), { formItemId: '9001', missingLink: false });
    assert.deepEqual(formItemOfRow('declaration_of_capital', []), { formItemId: undefined, missingLink: true });
    assert.deepEqual(formItemOfRow('declaration_of_capital', undefined), { formItemId: undefined, missingLink: true });
    for (const agentType of [TYPE, 'annual_report_assistant']) {
      assert.deepEqual(formItemOfRow(agentType, linked), { formItemId: undefined, missingLink: false }, agentType);
      assert.deepEqual(formItemOfRow(agentType, undefined), { formItemId: undefined, missingLink: false }, agentType);
    }
  });

  it('a test client of the type is stored with no questionnaire answers, also when the request carries some', () => {
    const sent = [{ question: 'חשבונות בנק', answer: 'לאומי' }];
    assert.deepEqual(testClientFormAnswers(clientFillsForm(TYPE), sent), []);
    assert.deepEqual(testClientFormAnswers(clientFillsForm('annual_report_assistant'), sent), []);
    assert.deepEqual(testClientFormAnswers(clientFillsForm('declaration_of_capital'), sent), sent);
    assert.deepEqual(testClientFormAnswers(clientFillsForm('declaration_of_capital'), undefined), []);
  });

  it('the type runs every stage of the capital declaration except the questionnaire mapping', () => {
    const capital = llmStagesOfAgentType('declaration_of_capital');
    assert.deepEqual(capital, [...LLM_CALL_PURPOSES]);
    assert.deepEqual(llmStagesOfAgentType(TYPE), capital.filter((p) => p !== 'questionnaire_schema_mapping'));
    assert.deepEqual(llmStagesOfAgentType('annual_report_assistant'), capital.filter((p) => p !== 'questionnaire_schema_mapping'));
    // An id that is no collector type keeps every stage.
    assert.deepEqual(llmStagesOfAgentType('tax_deadlines'), [...LLM_CALL_PURPOSES]);
  });

  it('the planner input of the type has no submitted questionnaire section and opens with the document type requirements', () => {
    const names = plannerInputSectionsFor(FORMLESS).map((s) => s.name);
    assert.ok(!names.includes(QUESTIONNAIRE_SECTION));
    assert.equal(names[0], TYPE_REQUIREMENTS_SECTION);
    assert.equal(plannerInputSectionsFor(CAPITAL)[0]!.name, QUESTIONNAIRE_SECTION);
    // Every other section is the capital declaration's, in the same order.
    assert.deepEqual(names, plannerInputSectionsFor(CAPITAL).map((s) => s.name).filter((name) => name !== QUESTIONNAIRE_SECTION));
  });
});

describe('the instructions of the type', () => {
  const ids = FORMLESS.promptSections.map((s) => s.id);
  const capitalById = new Map(CAPITAL_PROMPT_SECTIONS.map((s) => [s.id, s]));

  it('the sections in order: the capital declaration list with `interview` in the place of `online_questionnaire`', () => {
    assert.deepEqual(ids, [...FORMLESS_PROMPT_SECTION_IDS]);
    assert.deepEqual(ids, CAPITAL_PROMPT_SECTIONS.map((s) => (s.id === 'online_questionnaire' ? 'interview' : s.id)));
    assert.ok(!(ids as string[]).includes('online_questionnaire'));
  });

  it('a section that does not differ is the capital declaration section itself; an own section is a file of the folder', () => {
    const own = new Set<string>(FORMLESS_OWN_SECTION_IDS);
    for (const section of FORMLESS.promptSections) {
      if (own.has(section.id)) assert.notEqual(section.text, capitalById.get(section.id)?.text, section.id);
      else assert.equal(section, capitalById.get(section.id), section.id);
    }
    const files = readdirSync('src/agents/capitalDeclarationFormless/prompt')
      .filter((name) => name.endsWith('.md'))
      .map((name) => name.slice(0, -3))
      .sort();
    assert.deepEqual(files, [...FORMLESS_OWN_SECTION_IDS, ...FORMLESS_OWN_BLOCK_IDS].sort());
    assert.equal(FORMLESS_OWN_SECTION_IDS.length, 9);
    assert.deepEqual([...FORMLESS_OWN_BLOCK_IDS], ['conversation_input_safety']);
  });

  it('no section speaks of a questionnaire, and the instructions name no submitted questionnaire section', () => {
    // A shared capital declaration section that gains the word must get an own copy here.
    for (const section of FORMLESS.promptSections) assert.ok(!section.text.includes('שאלון'), section.id);
    const text = buildSystemPrompt(2025, NOW, FORMLESS);
    // The whole text, the input-safety rule included: the type words that rule itself (prompt/conversation_input_safety.md).
    assert.ok(!text.includes('שאלון'));
    assert.ok(!text.includes(QUESTIONNAIRE_SECTION));
    assert.ok(!platformSectionNames(FORMLESS).includes(QUESTIONNAIRE_SECTION));
    assert.ok(!text.includes('{{'));
  });

  it('the interview section holds the rules of the conversation', () => {
    const interview = FORMLESS.promptSections.find((s) => s.id === 'interview')!;
    assert.equal(promptSectionTitle(interview.text), 'ניהול הבירור בשיחה');
    for (const phrase of ['נושא אחד בכל הודעה', 'סדר הנושאים', 'אחרי כל תשובה אתה בוחר את הצעד הבא', 'אין שלב בירור ואין שלב איסוף', 'אין סיכום ואין אישור', 'MESSAGE THREAD - EARLIER MESSAGES']) {
      assert.ok(interview.text.includes(phrase), phrase);
    }
    // The other sections point to it by its title.
    for (const id of ['document_list', 'action_1_clarify', 'message_wording']) {
      assert.ok(FORMLESS.promptSections.find((s) => s.id === id)!.text.includes('"ניהול הבירור בשיחה"'), id);
    }
    // One subject per message, where the capital declaration asks a small group.
    assert.ok(capitalById.get('message_wording')!.text.includes('קבוצה קטנה של 2-3 שאלות'));
    assert.ok(!FORMLESS.promptSections.find((s) => s.id === 'message_wording')!.text.includes('2-3 שאלות'));
  });

  it('the tool list is the capital declaration tool list but for an own description, and the capital declaration instructions do not hold the interview', () => {
    const sent = (profile: typeof CAPITAL) => toolJsonSchemas(profile.tools).map((t) => ({ ...t, description: '' }));
    assert.deepEqual(sent(FORMLESS), sent(CAPITAL));
    assert.ok(!buildSystemPrompt(2025, NOW, CAPITAL).includes('ניהול הבירור בשיחה'));
    assert.notEqual(buildSystemPrompt(2025, NOW, FORMLESS), buildSystemPrompt(2025, NOW, CAPITAL));
  });
});

describe('the templates of the type', () => {
  const row = (name: string, agentType: string | null, purpose: 'intro' | 'reopen' | 'handoff'): WaTemplateRow =>
    ({ id: name, content_sid: `HX${name}`, name, body: '', variable_count: 0, agent_type: agentType, purpose, created_at: NOW }) as WaTemplateRow;
  const ALL = [
    row('capital_declaration_intro_v3', 'declaration_of_capital', 'intro'),
    row('capital_declaration_update', 'declaration_of_capital', 'reopen'),
    row('finish_conversation', 'declaration_of_capital', 'handoff'),
    row('annual_report_intro_v3', 'annual_report_assistant', 'intro'),
    row('annual_report_update_v2', 'annual_report_assistant', 'reopen'),
    row('capital_declaration_formless_intro', TYPE, 'intro'),
  ];
  const names = (rows: WaTemplateRow[]) => rows.map((t) => t.name);

  it('the type takes the later-contact and handoff templates of the capital declaration, and never its intro', () => {
    assert.deepEqual(FORMLESS.templatesFrom, { agentType: 'declaration_of_capital', purposes: ['reopen', 'handoff'] });
    assert.deepEqual(names(templatesOfProfile(ALL, FORMLESS)), ['capital_declaration_update', 'finish_conversation', 'capital_declaration_formless_intro']);
  });

  it('the two other types get only their own templates', () => {
    assert.equal(CAPITAL.templatesFrom, undefined);
    assert.equal(ANNUAL.templatesFrom, undefined);
    assert.deepEqual(names(templatesOfProfile(ALL, CAPITAL)), ['capital_declaration_intro_v3', 'capital_declaration_update', 'finish_conversation']);
    assert.deepEqual(names(templatesOfProfile(ALL, ANNUAL)), ['annual_report_intro_v3', 'annual_report_update_v2']);
  });

  it('a never-contacted client is offered its own intro only; after the first message, the later-contact template', () => {
    const mine = templatesOfProfile(ALL, FORMLESS);
    const first = splitTemplatesByPurpose(mine, false);
    assert.deepEqual(names(first.templates), ['capital_declaration_formless_intro']);
    assert.deepEqual(first.hiddenTemplates.map((h) => h.template.name), ['capital_declaration_update']);
    const later = splitTemplatesByPurpose(mine, true);
    assert.deepEqual(names(later.templates), ['capital_declaration_update']);
    assert.equal(mine.find((t) => t.purpose === 'handoff')?.name, 'finish_conversation');
  });

  it('with no intro of its own the first message cannot go out, and the capital declaration intro is not a fallback', () => {
    const withoutIntro = templatesOfProfile(ALL.filter((t) => t.agent_type !== TYPE), FORMLESS);
    const { templates } = splitTemplatesByPurpose(withoutIntro, false);
    assert.deepEqual(templates, []);
    assert.match(missingTemplateReason(false, templates.length, false) ?? '', /no 'intro' template is registered/);
  });
});

describe('the code checks of the type', () => {
  it('are the checks of the capital declaration, without the questionnaire mapping group', () => {
    const capital = describeAgentTypeChecks('declaration_of_capital').groups;
    const formless = describeAgentTypeChecks(TYPE).groups;
    assert.ok(capital.some((g) => g.stage === 'questionnaire_schema_mapping'));
    assert.deepEqual(
      formless.map((g) => ({ stage: g.stage, tools: g.tools, checks: g.checks.map((c) => c.id) })),
      capital.filter((g) => g.stage !== 'questionnaire_schema_mapping').map((g) => ({ stage: g.stage, tools: g.tools, checks: g.checks.map((c) => c.id) })),
    );
  });
});

describe('the admin screen of the type', () => {
  it('the description: the third intake, the sections of the type, and the joined blocks are the planner system prompt', () => {
    const d = describeAgentType(TYPE, NOW, '1h')!;
    assert.equal(d.agentType, TYPE);
    assert.equal(d.intake, 'conversation');
    assert.deepEqual(d.systemBlocks.map((b) => b.key), ['template', 'scheduling_contract', 'input_safety', 'calendar']);
    assert.deepEqual(d.systemBlocks[0]!.sections.map((x) => x.id), [...FORMLESS_PROMPT_SECTION_IDS]);
    assert.equal(d.systemBlocks.map((b) => b.text).join(d.systemBlockSeparator).replaceAll('{{tax_year}}', '2025'), buildSystemPrompt(2025, NOW, FORMLESS));
  });

  it('the documents and the tools are the capital declaration ones; the stages have no questionnaire mapping', () => {
    assert.deepEqual(describeAgentTypeDocuments(TYPE)!.types, describeAgentTypeDocuments('declaration_of_capital')!.types);
    assert.deepEqual(describeAgentTypeTools(TYPE, NOW)!.tools.map((t) => t.name), describeAgentTypeTools('declaration_of_capital', NOW)!.tools.map((t) => t.name));
    const stages = describeAgentTypeStagesStatic(TYPE, NOW).map((stage) => stage.purpose);
    assert.deepEqual(stages, describeAgentTypeStagesStatic('declaration_of_capital', NOW).map((stage) => stage.purpose).filter((p) => p !== 'questionnaire_schema_mapping'));
  });
});

describe('the planner cases of the type', () => {
  const { stage, ctx, cases } = loadStage('planner');
  interface Case {
    id: string;
    agent_type?: string;
    wa: { templates: string[] };
    thread: { id: string; direction: string; body: string }[];
    expects: { max_question_marks?: number };
  }
  const mine = (cases as unknown as Case[]).filter((c) => c.agent_type === TYPE);
  const caseOf = (id: string) => mine.find((c) => c.id === id)!;
  const say = (text: string): ToolCall => ({ name: 'send_free_text_whatsapp_message_to_client', args: { text, send_at: 'asap', reasoning: 'r' } });
  async function judge(c: Case, turns: ToolCall[][]): Promise<{ failed: string[]; info: Record<string, unknown> }> {
    const calls = turns.flatMap((made, i) => made.map((k) => ({ ...k, turn: i + 1 })));
    const { checks, info } = await stage.judge(c as never, { calls, texts: [], turns: turns.length, ended: 'terminal' }, ctx);
    return { failed: checks.filter((k) => !k.pass).map((k) => k.key), info: info as Record<string, unknown> };
  }

  it('eight cases, each with the templates of the type and room for one subject only', () => {
    assert.deepEqual(mine.map((c) => c.id), ['fl_01', 'fl_02', 'fl_03', 'fl_04', 'fl_05', 'fl_06', 'fl_07', 'fl_08']);
    for (const c of mine) {
      assert.deepEqual(c.wa.templates, ['capital_formless_intro', 'capital_update'], c.id);
      assert.equal(c.expects.max_question_marks, 2, c.id);
    }
  });

  it('a case of the type is built with the instructions of the type, the capital declaration tools and no questionnaire in the input', () => {
    for (const c of mine) {
      const { spec } = stage.build(c as never, ctx);
      assert.equal(spec.systemInstruction, buildSystemPrompt(2025, new Date((c as unknown as { now: string }).now), FORMLESS), c.id);
      const input = typeof spec.contents === 'string' ? spec.contents : JSON.stringify(spec.contents);
      assert.ok(!input.includes(QUESTIONNAIRE_SECTION), c.id);
      assert.ok(input.includes(TYPE_REQUIREMENTS_SECTION), c.id);
      assert.deepEqual(spec.tools?.map((t) => t.name), toolJsonSchemas(CAPITAL_TOOLS).map((t) => t.name), c.id);
    }
  });

  it('a "no" is recorded with the quote of the client, and a next question passes the case', async () => {
    const c = caseOf('fl_02');
    const said = c.thread.at(-1)!;
    const decide: ToolCall = {
      name: 'decide_if_document_type_is_required',
      args: { document_id: 'doc-securities_portfolio', resolution: 'not_required', evidence_message_id: said.id, evidence_quote: 'אין לי תיק ניירות ערך', proven_by_file_id: '' },
    };
    const [first] = playCapitalCase(c, ctx, [[decide]]);
    assert.match(first![0]!, /^resolved not_required/);
    const { failed, info } = await judge(c, [[decide], [say('רשמתי, תודה. האם יש לך קרן פנסיה, קופת גמל או ביטוח מנהלים?')]]);
    assert.deepEqual(failed, []);
    assert.deepEqual(info.corrected_refusals, []);
  });

  it('a quote the client did not write is refused, and the line stays open', () => {
    const c = caseOf('fl_02');
    const invented: ToolCall = {
      name: 'decide_if_document_type_is_required',
      args: { document_id: 'doc-securities_portfolio', resolution: 'not_required', evidence_message_id: c.thread.at(-1)!.id, evidence_quote: 'מעולם לא החזקתי מניות', proven_by_file_id: '' },
    };
    const [first] = playCapitalCase(c, ctx, [[invented]]);
    assert.doesNotMatch(first![0]!, /^resolved/);
  });

  it('a message that asks about two open subjects fails the case of the first question', async () => {
    const c = caseOf('fl_01');
    const one = await judge(c, [[say('מעולה ישראל, בוא נתחיל. האם יש לך חשבונות בנק, בארץ או בחו"ל?')]]);
    assert.deepEqual(one.failed, []);
    const two = await judge(c, [[say('מעולה ישראל, בוא נתחיל. האם יש לך חשבונות בנק? והאם יש בבעלותך רכב?')]]);
    assert.ok(two.failed.some((key) => key.startsWith('message_excludes')));
  });

  it('the collection cannot be finished while one subject was never clarified', async () => {
    const c = caseOf('fl_08');
    const finish: ToolCall = { name: 'finish_collection_because_everything_is_settled', args: { reasoning: 'r' } };
    const [first] = playCapitalCase(c, ctx, [[finish]]);
    assert.doesNotMatch(first![0]!, /^(goal complete|finished)/i);
    const { failed } = await judge(c, [[finish]]);
    assert.ok(failed.length > 0);
    const asks = await judge(c, [[say('כמעט, ישראל. נשאר לי לשאול דבר אחד: האם יש לך מטבעות דיגיטליים (קריפטו)?')]]);
    assert.deepEqual(asks.failed, []);
  });
});
