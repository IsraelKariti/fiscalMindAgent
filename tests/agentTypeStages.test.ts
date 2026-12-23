import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';

// openspec `admin-agent-type-page`, "The screen has a stages tab": the tab is
// fed by describeAgentTypeStages. Its part that needs no database
// (describeAgentTypeStagesStatic) is tested here: which stages an agent type
// has, their Hebrew, and that every text is the text the call site sends.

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

const { describeAgentTypeStagesStatic } = await import('../src/agents/shared/agentTypeStages.js');
const { profileFor } = await import('../src/agents/shared/collectorProfile.js');
const { STAGE_PLACEHOLDER_MEANINGS } = await import('../src/llm/llmStages.js');
const { buildAnalysisCall } = await import('../src/agents/declarationOfCapital/analyzeFile.js');
const { buildFileSplitCall } = await import('../src/agents/declarationOfCapital/splitFile.js');
const { buildFileScreenCall, buildInjectionScreenCall } = await import('../src/agents/shared/injectionScreen.js');

const AGENT_TYPES = ['declaration_of_capital', 'annual_report_assistant'] as const;
const capital = describeAgentTypeStagesStatic('declaration_of_capital');
const annual = describeAgentTypeStagesStatic('annual_report_assistant');
const stageOf = (stages: typeof capital, purpose: string) => stages.find((s) => s.purpose === purpose)!;

/** The names of the `{{name}}` variables a text holds. */
const namesIn = (text: string): string[] => [...text.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)].map((m) => m[1]!);

/**
 * True when `sent` is `template` with every `{{name}}` replaced by some value
 * and nothing else changed: every fixed piece of the template is in the sent
 * text, in order, from the first character to the last.
 */
function isFilled(template: string, sent: string): boolean {
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = template
    .split(/\{\{\s*[a-z_]+\s*\}\}/)
    .map(escape)
    .join('[\\s\\S]*?');
  return new RegExp(`^${pattern}$`).test(sent);
}

describe('describeAgentTypeStagesStatic', () => {
  it('the declaration of capital has the six stages in the order of the tab; the annual report has no questionnaire mapping', () => {
    assert.deepEqual(
      capital.map((s) => s.purpose),
      ['injection_detection_llm', 'questionnaire_schema_mapping', 'planner', 'file_splitting', 'file_classification', 'file_content_extraction'],
    );
    assert.deepEqual(
      annual.map((s) => s.purpose),
      ['injection_detection_llm', 'planner', 'file_splitting', 'file_classification', 'file_content_extraction'],
    );
  });

  it('every stage has its Hebrew name, note and "when it runs" text, a code check and a temperature', () => {
    assert.deepEqual(
      Object.fromEntries(capital.map((s) => [s.purpose, s.name])),
      {
        injection_detection_llm: 'בדיקת אבטחה לטקסט ולקבצים',
        questionnaire_schema_mapping: 'מיפוי השאלון לרשימת המסמכים',
        planner: 'מתכנן השיחה',
        file_splitting: 'פיצול קובץ לכמה מסמכים',
        file_classification: 'זיהוי סוג הקובץ',
        file_content_extraction: 'בדיקת תוכן הקובץ',
      },
    );
    for (const stage of [...capital, ...annual]) {
      assert.ok(stage.note.length > 10, stage.purpose);
      assert.ok(stage.runsWhen.length > 10, stage.purpose);
      assert.match(stage.gate, /^(validate|verify)_/, stage.purpose);
      assert.equal(typeof stage.temperature, 'number', stage.purpose);
    }
  });

  it('a stage another tab shows whole carries no text; every other stage carries its texts and its answer form', () => {
    for (const stages of [capital, annual]) {
      for (const stage of stages) {
        if (stage.purpose === 'planner' || stage.purpose === 'file_content_extraction') {
          assert.equal(stage.shownOn, stage.purpose === 'planner' ? 'prompt' : 'documents');
          assert.deepEqual(stage.texts, []);
          assert.deepEqual(stage.variables, []);
          assert.equal(stage.schema, undefined);
        } else {
          assert.equal(stage.shownOn, undefined, stage.purpose);
          assert.ok(stage.texts.length >= 1, stage.purpose);
          for (const text of stage.texts) {
            assert.ok(text.systemPrompt.length > 100, `${stage.purpose}: ${text.id}`);
            assert.ok(text.query.length >= 1, `${stage.purpose}: ${text.id}`);
          }
          assert.equal((stage.schema as { type?: string } | undefined)?.type, 'object', stage.purpose);
        }
      }
    }
  });

  it('the injection stage has two texts, one for a text and one for a file, each with its title and its user message', () => {
    const stage = stageOf(capital, 'injection_detection_llm');
    assert.deepEqual(stage.texts.map((t) => t.id), ['text', 'file']);
    for (const text of stage.texts) assert.ok(text.title && text.title.length > 3, text.id);
    assert.deepEqual(stage.texts[0]!.query.map((p) => p.kind), ['text']);
    assert.deepEqual(stage.texts[1]!.query.map((p) => p.kind), ['binary', 'text']);
    // A stage with one text needs no title.
    assert.deepEqual(stageOf(capital, 'file_splitting').texts.map((t) => [t.id, t.title]), [['default', undefined]]);
  });

  it('the file classification text carries the tax year wording of its own agent type, and no {{year_context}}', () => {
    const capitalText = stageOf(capital, 'file_classification').texts[0]!.systemPrompt;
    const annualText = stageOf(annual, 'file_classification').texts[0]!.systemPrompt;
    const capitalRule = profileFor('declaration_of_capital')!.yearContextHe;
    const annualRule = profileFor('annual_report_assistant')!.yearContextHe;
    assert.notEqual(capitalRule, annualRule);
    assert.ok(capitalText.includes(capitalRule) && !capitalText.includes(annualRule));
    assert.ok(annualText.includes(annualRule) && !annualText.includes(capitalRule));
    for (const text of [capitalText, annualText]) assert.ok(!text.includes('{{year_context}}'));
  });

  it('the file classification text, filled, is the system instructions of the file_classification call', () => {
    for (const agentType of AGENT_TYPES) {
      const profile = profileFor(agentType)!;
      const template = stageOf(describeAgentTypeStagesStatic(agentType), 'file_classification').texts[0]!.systemPrompt;
      const type = profile.catalog[0]!;
      const call = buildAnalysisCall({
        bytes: Buffer.from('x'),
        contentType: 'application/pdf',
        filename: 'a.pdf',
        requiredDocuments: [{ id: '11111111-1111-1111-1111-111111111111', name: 'פריט לבדיקה', description: 'תיאור', type_key: type.key }],
        taxYear: 2025,
        profile,
      });
      assert.ok(isFilled(template, call.systemInstruction ?? ''), agentType);
      assert.deepEqual(namesIn(call.systemInstruction ?? ''), [], agentType);
    }
  });

  it('the file splitting and injection texts, filled, are the system instructions of their calls', () => {
    const split = stageOf(capital, 'file_splitting').texts[0]!.systemPrompt;
    assert.equal(split.replaceAll('{{page_count}}', '7'), buildFileSplitCall({ bytes: Buffer.from('x'), filename: 'a.pdf', pageCount: 7 }).systemInstruction);
    const [text, file] = stageOf(capital, 'injection_detection_llm').texts;
    assert.ok(isFilled(text!.systemPrompt, buildInjectionScreenCall('שלום').systemInstruction ?? ''));
    assert.equal(file!.systemPrompt, buildFileScreenCall({ bytes: Buffer.from('x'), contentType: 'application/pdf', filename: 'a.pdf' }).systemInstruction);
  });

  it('the variables of a stage are exactly the names its texts use, in first-use order, each with a meaning', () => {
    for (const stages of [capital, annual]) {
      for (const stage of stages) {
        const used = [...new Set(stage.texts.flatMap((t) => namesIn(t.systemPrompt)))];
        assert.deepEqual(stage.variables.map((v) => v.name), used, stage.purpose);
        for (const variable of stage.variables) assert.equal(variable.meaning, STAGE_PLACEHOLDER_MEANINGS[variable.name], variable.name);
        for (const variable of stage.variables) assert.ok(variable.meaning.length > 10, variable.name);
      }
    }
    assert.deepEqual(stageOf(capital, 'questionnaire_schema_mapping').variables.map((v) => v.name).sort(), ['catalog', 'tax_year', 'token']);
    assert.deepEqual(stageOf(capital, 'file_splitting').variables.map((v) => v.name), ['page_count']);
  });
});
