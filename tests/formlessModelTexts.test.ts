import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

/**
 * No text the model of the formless capital declaration type receives names a
 * questionnaire (openspec `capital-declaration-formless`, "No text the model of
 * the type receives names a questionnaire"): its clients fill no form, so a
 * text written for a client who filled one is not shared with it. The type
 * words that text itself, and shares every other text with the declaration of
 * capital.
 *
 * This file collects every platform text of a model call made for a client of
 * the type and fails for one that holds the word. It also holds the two
 * own texts to their originals, and the other agent types to what they
 * received before.
 */
for (const [key, value] of Object.entries({
  DATABASE_URL: 'postgres://x',
  REDIS_URL: 'redis://x',
  GEMINI_API_KEY: 'test',
  ANTHROPIC_API_KEY: 'test',
  OPENAI_API_KEY: 'test',
  SECRET_ENC_KEY: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  RESEND_API_KEY: 'test',
})) {
  process.env[key] ??= value;
}
process.env.ACCOUNTANT_TIMEZONE = 'Asia/Jerusalem';

const { profileFor, clientFillsForm } = await import('../src/agents/shared/collectorProfile.js');
const { buildSystemPrompt, buildClientIdentitySection, systemPromptBlocks, maritalStatusText } = await import('../src/agents/declarationOfCapital/prompt.js');
const { toolJsonSchemas, sharedNameOf, DECISION_TOOLS } = await import('../src/agents/declarationOfCapital/decisionTools.js');
const { CAPITAL_TOOLS } = await import('../src/agents/declarationOfCapital/capitalTools.js');
const { inCapitalToolNames } = await import('../src/agents/declarationOfCapital/toolNames.js');
const { FORMLESS_OWN_DESCRIPTIONS, FORMLESS_TOOLS } = await import('../src/agents/capitalDeclarationFormless/tools.js');
const { FORMLESS_OWN_BLOCKS } = await import('../src/agents/capitalDeclarationFormless/prompt/index.js');
const { SHARED_PROMPT_TEXT } = await import('../src/agents/shared/prompt/index.js');
const { buildInjectionScreenCall, SCREEN_PROMPT, FILE_SCREEN_PROMPT, DEFAULT_SCREEN_TYPED_CONTENT } = await import('../src/agents/shared/injectionScreen.js');
const { testClientSpouseSource } = await import('../src/agents/declarationOfCapital/testClientSchema.js');
const { describeAgentTypeStagesStatic } = await import('../src/agents/shared/agentTypeStages.js');
const { describeAgentTypeDocuments } = await import('../src/agents/shared/agentTypeDocuments.js');
const { describeAgentTypeChecks } = await import('../src/agents/shared/agentTypeChecks.js');
const { describeAgentTypeTools } = await import('../src/agents/shared/agentTypeTools.js');
const { describeAgentType } = await import('../src/agents/shared/agentTypeDescription.js');
const { loadStage, playCapitalCase } = await import('../evals/stages.js');
type ClientRow = import('../src/db/types.js').ClientRow;
type ToolCall = import('../src/agents/declarationOfCapital/decisionTools.js').ToolCall;

const TYPE = 'capital_declaration_formless';
const FORMLESS = profileFor(TYPE)!;
const CAPITAL = profileFor('declaration_of_capital')!;
const ANNUAL = profileFor('annual_report_assistant')!;
const NOW = new Date('2026-03-01T10:00:00Z');
const TOKEN = 'a1b2c3d4';

/** The words that name a questionnaire or the answers of a form. */
const FORM_WORDS = [/שאלון/, /questionnaire/i, /תשובות טופס/];
const formWordIn = (text: string): string | null => FORM_WORDS.find((word) => word.test(text))?.source ?? null;

const client = (agentFields: Record<string, unknown>): ClientRow => ({ id: 'c1', name: 'דנה לוי', agent_fields: agentFields }) as unknown as ClientRow;
const MARRIED = client({ id_number: '025699448', marital_status: 'married', spouse: { name: 'מיכל לוי', name_source: 'crm', id_number: '123456782', id_source: 'crm' } });

const plannerStage = loadStage('planner');
interface Case {
  id: string;
  agent_type?: string;
  thread: { id: string; direction: string; body: string }[];
}
const formlessCases = (plannerStage.cases as unknown as Case[]).filter((c) => c.agent_type === TYPE);

/** Every platform text of a model call of the type: a label, and the text. */
function textsTheModelReceives(): [string, string][] {
  const texts: [string, string][] = [];
  for (const block of systemPromptBlocks(2025, NOW, FORMLESS)) texts.push([`system instructions, block ${block.key}`, block.text]);
  for (const tool of toolJsonSchemas(FORMLESS.tools)) texts.push([`tool ${tool.name}`, JSON.stringify(tool)]);
  texts.push(['CLIENT IDENTITY of a married client', buildClientIdentitySection(TOKEN, MARRIED, true, FORMLESS)]);
  texts.push(['CLIENT IDENTITY of a client with nothing on file', buildClientIdentitySection(TOKEN, client({}), false, FORMLESS)]);
  texts.push(['the text security screen', buildInjectionScreenCall('x', FORMLESS.screenTypedContentHe).systemInstruction ?? '']);
  texts.push(['the file security screen', FILE_SCREEN_PROMPT]);
  // The instructions, the request form and the answer form of every stage of the type but the planner, with the examples of its variables.
  for (const stage of describeAgentTypeStagesStatic(TYPE, NOW)) {
    for (const text of stage.texts ?? []) {
      const { systemPrompt, query, schema, examples } = text as { systemPrompt?: unknown; query?: unknown; schema?: unknown; examples?: unknown };
      texts.push([`stage ${stage.purpose}, text ${text.id}`, JSON.stringify({ systemPrompt, query, schema, examples })]);
    }
  }
  // The document types: their names, descriptions and guidance are written into the requests.
  texts.push(['the document types', JSON.stringify(describeAgentTypeDocuments(TYPE))]);
  return texts;
}

describe('no text the model of the formless type receives names a questionnaire', () => {
  it('the system instructions, the tools, the client identity, the screens, the stages and the document types', () => {
    const texts = textsTheModelReceives();
    assert.ok(texts.length > 40, 'the list of texts is built');
    for (const [label, text] of texts) assert.equal(formWordIn(text), null, `${label} names a questionnaire`);
  });

  it('a planner request of the type: its instructions, its tools and the blocks the code writes into its input', () => {
    assert.ok(formlessCases.length > 0);
    for (const c of formlessCases) {
      const { spec } = plannerStage.stage.build(c as never, plannerStage.ctx);
      assert.equal(formWordIn(spec.systemInstruction ?? ''), null, `${c.id}: the instructions`);
      assert.equal(formWordIn(JSON.stringify(spec.tools ?? [])), null, `${c.id}: the tools`);
      // The input also holds what the client wrote: the words of the case's own thread are data, not a text of the platform.
      let input = typeof spec.contents === 'string' ? spec.contents : JSON.stringify(spec.contents);
      for (const message of c.thread) input = input.split(JSON.stringify(message.body).slice(1, -1)).join('').split(message.body).join('');
      assert.equal(formWordIn(input), null, `${c.id}: the input`);
    }
  });

  it('the search finds the word where it is: the shared safety rule and the vehicle description of the capital declaration', () => {
    assert.equal(formWordIn(SHARED_PROMPT_TEXT.input_safety), 'שאלון');
    assert.equal(formWordIn(CAPITAL_TOOLS.find((t) => sharedNameOf(t) === 'state_vehicle')!.description), 'questionnaire');
    assert.equal(formWordIn(buildClientIdentitySection(TOKEN, MARRIED, true, CAPITAL)), 'questionnaire');
    assert.equal(formWordIn(buildInjectionScreenCall('x').systemInstruction ?? ''), 'תשובות טופס');
  });
});

describe('the input-safety rule of the type', () => {
  const PHRASE = 'תשובות השאלון, ';

  it('is the shared rule without the questionnaire answers, and nothing else differs', () => {
    assert.equal(SHARED_PROMPT_TEXT.input_safety.split(PHRASE).length, 2, 'the shared rule names the questionnaire answers once');
    assert.equal(FORMLESS_OWN_BLOCKS.input_safety.text, SHARED_PROMPT_TEXT.input_safety.replace(PHRASE, ''));
    assert.equal(FORMLESS_OWN_BLOCKS.input_safety.id, 'conversation_input_safety');
  });

  it('is the block the system instructions of the type carry, with the other kinds of client content', () => {
    const block = systemPromptBlocks(2025, NOW, FORMLESS).find((b) => b.key === 'input_safety')!.text;
    for (const kind of ['הודעות בשרשור', 'שמות קבצים', 'תוכן קבצים וניתוחיהם', 'תוויות שהלקוח מסר', 'שורות גיליון', 'מסמכים']) assert.ok(block.includes(kind), kind);
    assert.ok(!block.includes('{{'));
    assert.ok(buildSystemPrompt(2025, NOW, FORMLESS).includes(block));
  });

  it('the agent type screen names the own file of the block', () => {
    const blocks = describeAgentType(TYPE, NOW, '5m')!.systemBlocks;
    assert.deepEqual(blocks.find((b) => b.key === 'input_safety')!.sections.map((s) => s.id), ['conversation_input_safety']);
    assert.deepEqual(describeAgentType('declaration_of_capital', NOW, '5m')!.systemBlocks.find((b) => b.key === 'input_safety')!.sections.map((s) => s.id), ['input_safety']);
  });
});

describe('the tools of the type', () => {
  it('are the fifteen capital declaration tools: the same names, order and parameters', () => {
    assert.equal(FORMLESS.tools, FORMLESS_TOOLS);
    const withoutDescription = (tools: typeof CAPITAL_TOOLS) => toolJsonSchemas(tools).map((t) => ({ ...t, description: '' }));
    assert.equal(FORMLESS_TOOLS.length, 15);
    assert.deepEqual(withoutDescription(FORMLESS_TOOLS), withoutDescription(CAPITAL_TOOLS));
  });

  it('a tool with no own description is the capital declaration tool object itself', () => {
    FORMLESS_TOOLS.forEach((tool, i) => {
      if (FORMLESS_OWN_DESCRIPTIONS[sharedNameOf(tool)] === undefined) assert.equal(tool, CAPITAL_TOOLS[i], tool.name);
      else assert.notEqual(tool.description, CAPITAL_TOOLS[i]!.description, tool.name);
    });
    assert.deepEqual(Object.keys(FORMLESS_OWN_DESCRIPTIONS), ['state_vehicle']);
  });

  it('the own description of the vehicle tool is the capital declaration one without the questionnaire, word for word', () => {
    const shared = DECISION_TOOLS.find((t) => t.name === 'state_vehicle')!.description;
    const PHRASE = ' or the questionnaire';
    assert.equal(shared.split(PHRASE).length, 2, 'the capital declaration description names the questionnaire once');
    assert.equal(FORMLESS_OWN_DESCRIPTIONS.state_vehicle, shared.replace(PHRASE, ''));
    const sent = FORMLESS_TOOLS.find((t) => sharedNameOf(t) === 'state_vehicle')!.description;
    assert.equal(sent, inCapitalToolNames(shared.replace(PHRASE, '')));
    assert.ok(sent.includes("the car's name in the item name is not a quote"));
  });

  it('every own description belongs to a tool whose capital declaration description names the questionnaire', () => {
    for (const name of Object.keys(FORMLESS_OWN_DESCRIPTIONS)) {
      assert.notEqual(formWordIn(DECISION_TOOLS.find((t) => t.name === name)!.description), null, `${name} has an own description for no reason`);
    }
  });

  it('the tools tab of the type shows the own description', () => {
    const tools = describeAgentTypeTools(TYPE, NOW)!.tools;
    assert.equal(formWordIn(JSON.stringify(tools.map((t) => (t as { description?: string }).description ?? ''))), null);
  });
});

describe('the client identity of the type', () => {
  it('the marital status names the CRM card as its source', () => {
    assert.match(buildClientIdentitySection(TOKEN, MARRIED, true, FORMLESS), /married \(CRM card\)/);
    assert.match(buildClientIdentitySection(TOKEN, client({ marital_status: 'not_married' }), false, FORMLESS), /not married \(CRM card\)/);
    assert.equal(maritalStatusText(null, 'CRM card'), 'unknown');
  });

  it('the capital declaration and the annual report read the text they read before', () => {
    for (const profile of [CAPITAL, ANNUAL, undefined]) {
      assert.match(buildClientIdentitySection(TOKEN, MARRIED, true, profile), /married \(questionnaire\)/);
      assert.match(buildClientIdentitySection(TOKEN, client({ marital_status: 'not_married' }), false, profile), /not married \(questionnaire\)/);
    }
    assert.equal(CAPITAL.maritalStatusSourceEn, undefined);
    assert.equal(ANNUAL.maritalStatusSourceEn, undefined);
  });

  it('a spouse of a test client is stored as coming from the CRM card, for a type whose clients fill no form', () => {
    assert.equal(testClientSpouseSource(clientFillsForm(TYPE)), 'crm');
    assert.equal(testClientSpouseSource(clientFillsForm('annual_report_assistant')), 'crm');
    assert.equal(testClientSpouseSource(clientFillsForm('declaration_of_capital')), 'questionnaire');
    const typed = client({ spouse: { name: 'מיכל לוי', name_source: testClientSpouseSource(clientFillsForm(TYPE)) } });
    assert.match(buildClientIdentitySection(TOKEN, typed, false, FORMLESS), /name from CRM card/);
  });
});

describe('the text security screen', () => {
  // The text every agent type received before the kind of typed content became a variable (2027-01-02), with {{token}} unfilled.
  const BEFORE = 'dd655abbbd0ea4f7ff8c8550e6a0e888d480ef350fe782b6982f9ebe0c2d6ffa';
  const unfilled = (typed: string) => SCREEN_PROMPT.replaceAll('{{typed_content}}', typed);

  it('with the shared phrase it is, character for character, the text it was', () => {
    assert.equal(createHash('sha256').update(unfilled(DEFAULT_SCREEN_TYPED_CONTENT), 'utf8').digest('hex'), BEFORE);
    assert.equal(CAPITAL.screenTypedContentHe, undefined);
    assert.equal(ANNUAL.screenTypedContentHe, undefined);
    const sent = buildInjectionScreenCall('x').systemInstruction!;
    assert.ok(sent.includes(`(${DEFAULT_SCREEN_TYPED_CONTENT})`));
    assert.ok(!sent.includes('{{'));
  });

  it('for a message of a client of the type it says a chat message, and no form answers', () => {
    const sent = buildInjectionScreenCall('x', FORMLESS.screenTypedContentHe).systemInstruction!;
    assert.ok(sent.includes("תוכן שהקליד משתמש חיצוני (הודעת צ'אט)"));
    assert.ok(!sent.includes('טופס'));
    assert.ok(!sent.includes('{{'));
    // Only the phrase differs.
    assert.equal(sent.replace("(הודעת צ'אט)", `(${DEFAULT_SCREEN_TYPED_CONTENT})`).replace(/[0-9a-f]{8}/g, ''), buildInjectionScreenCall('x').systemInstruction!.replace(/[0-9a-f]{8}/g, ''));
  });

  it('the inbound screen passes the phrase of the client agent type', () => {
    const source = readFileSync('src/agents/declarationOfCapital/screenInbound.ts', 'utf8');
    assert.ok(source.includes('typedContentHe: profileFor(ctx.instance?.agent_type)?.screenTypedContentHe'));
  });

  it('the stages tab of the type shows the phrase of the type as the example of the variable', () => {
    const example = (agentType: string) => {
      const stage = describeAgentTypeStagesStatic(agentType, NOW).find((s) => s.purpose === 'injection_detection_llm')!;
      assert.ok(stage.variables.some((v) => v.name === 'typed_content'));
      return (stage.texts.find((text) => text.id === 'text') as { examples: Record<string, string> }).examples.typed_content;
    };
    assert.equal(example(TYPE), "הודעת צ'אט");
    assert.equal(example('declaration_of_capital'), DEFAULT_SCREEN_TYPED_CONTENT);
  });
});

describe('the refusal texts a planner check can return to the type', () => {
  /**
   * A check listed for the type whose text names a questionnaire, and why that
   * text never reaches the model of the type. A new one fails the test below
   * until it is worded without the word, or proven unreachable and named here.
   */
  const UNREACHABLE: Record<string, string> = {
    checklist_tools_need_questionnaire: 'returned only for a run with no intake state; every run of the type has one (the test below plays a list tool call)',
  };

  /** The string literals of a function's code, without the id of the check itself. */
  function literalsOf(code: string, id: string): string[] {
    const found = code.match(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g) ?? [];
    return found.map((literal) => literal.slice(1, -1)).filter((literal) => literal !== id);
  }

  const listed = describeAgentTypeChecks(TYPE)!.groups.flatMap((group) => group.checks.map((check) => ({ stage: group.stage, ...(check as { id: string; code: string }) })));

  it('every check of the type is read', () => {
    assert.ok(listed.length > 100);
    for (const check of listed) assert.ok(typeof check.code === 'string' && check.code.length > 0, check.id);
  });

  it('no text of a check of the type names a questionnaire, but the ones proven unreachable', () => {
    const withWord = listed.filter((check) => literalsOf(check.code, check.id).some((literal) => formWordIn(literal) !== null)).map((check) => check.id);
    assert.deepEqual([...new Set(withWord)].sort(), Object.keys(UNREACHABLE).sort());
  });

  it('a list tool call of a run of the type is not refused for a missing questionnaire', () => {
    const c = formlessCases.find((candidate) => candidate.id === 'fl_02')!;
    const said = c.thread.at(-1)!;
    const decide: ToolCall = {
      name: 'decide_if_document_type_is_required',
      args: { document_id: 'doc-securities_portfolio', resolution: 'not_required', evidence_message_id: said.id, evidence_quote: 'אין לי תיק ניירות ערך', proven_by_file_id: '' },
    };
    const [first] = playCapitalCase(c, plannerStage.ctx, [[decide]]);
    assert.match(first![0]!, /^resolved not_required/);
    assert.equal(formWordIn(first![0]!), null);
  });
});
