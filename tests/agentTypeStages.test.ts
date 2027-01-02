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
const { EXTRACTION_PLACEHOLDER_MEANINGS } = await import('../src/agents/declarationOfCapital/documentTypes/types.js');
const { DOCUMENT_TYPES, GENERIC_DOCUMENT_TYPE, documentTypeSpec } = await import('../src/agents/declarationOfCapital/documentTypes/index.js');
const { fillExtractionPrompt } = await import('../src/agents/declarationOfCapital/extractionCall.js');
const { catalogSeedRows } = await import('../src/agents/declarationOfCapital/catalog.js');
const { buildAnalysisCall } = await import('../src/agents/declarationOfCapital/analyzeFile.js');
const { buildFileSplitCall } = await import('../src/agents/declarationOfCapital/splitFile.js');
const { buildFileScreenCall, buildInjectionScreenCall } = await import('../src/agents/shared/injectionScreen.js');

const AGENT_TYPES = ['declaration_of_capital', 'annual_report_assistant', 'capital_declaration_formless'] as const;
// The examples are built for the last tax year that ended: 2025 at this date.
const NOW = new Date('2026-06-01T09:00:00Z');
const capital = describeAgentTypeStagesStatic('declaration_of_capital', NOW);
const annual = describeAgentTypeStagesStatic('annual_report_assistant', NOW);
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
  it('the declaration of capital has the eight stages in the order of the tab; the annual report has no questionnaire mapping', () => {
    assert.deepEqual(
      capital.map((s) => s.purpose),
      ['injection_detection_llm', 'questionnaire_schema_mapping', 'planner', 'message_judge', 'page_orientation', 'file_splitting', 'file_classification', 'file_content_extraction'],
    );
    assert.deepEqual(
      annual.map((s) => s.purpose),
      ['injection_detection_llm', 'planner', 'message_judge', 'page_orientation', 'file_splitting', 'file_classification', 'file_content_extraction'],
    );
  });

  it('every stage has its Hebrew name, note and "when it runs" text, a code check and a temperature', () => {
    assert.deepEqual(
      Object.fromEntries(capital.map((s) => [s.purpose, s.name])),
      {
        injection_detection_llm: 'בדיקת אבטחה לטקסט ולקבצים',
        questionnaire_schema_mapping: 'מיפוי השאלון לרשימת המסמכים',
        planner: 'מתכנן השיחה',
        message_judge: 'שופט ההודעות',
        page_orientation: 'זיהוי כיוון העמודים הסרוקים',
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

  it('the planner, which the prompt tab shows whole, carries no text; every other stage carries its texts and an answer form', () => {
    for (const stages of [capital, annual]) {
      for (const stage of stages) {
        if (stage.purpose === 'planner') {
          assert.equal(stage.shownOn, 'prompt');
          assert.deepEqual(stage.texts, []);
          assert.deepEqual(stage.variables, []);
          assert.equal(stage.schema, undefined);
          continue;
        }
        assert.equal(stage.shownOn, undefined, stage.purpose);
        assert.ok(stage.texts.length >= 1, stage.purpose);
        for (const text of stage.texts) {
          assert.ok(text.systemPrompt.length > 100, `${stage.purpose}: ${text.id}`);
          assert.ok(text.query.length >= 1, `${stage.purpose}: ${text.id}`);
        }
        if (stage.purpose === 'file_content_extraction') {
          // The file check has one answer form per document type, on the text.
          assert.equal(stage.schema, undefined);
          for (const text of stage.texts) assert.equal((text.schema as { type?: string } | undefined)?.type, 'object', text.id);
        } else {
          assert.equal((stage.schema as { type?: string } | undefined)?.type, 'object', stage.purpose);
          for (const text of stage.texts) assert.equal(text.schema, undefined, `${stage.purpose}: ${text.id}`);
          assert.equal(stage.textChoice, undefined, stage.purpose);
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
        const meanings = stage.purpose === 'file_content_extraction' ? EXTRACTION_PLACEHOLDER_MEANINGS : STAGE_PLACEHOLDER_MEANINGS;
        assert.deepEqual(stage.variables.map((v) => v.name), used, stage.purpose);
        for (const variable of stage.variables) assert.equal(variable.meaning, meanings[variable.name], variable.name);
        for (const variable of stage.variables) assert.ok(variable.meaning.length > 10, variable.name);
      }
    }
    assert.deepEqual(stageOf(capital, 'questionnaire_schema_mapping').variables.map((v) => v.name).sort(), ['catalog', 'tax_year', 'token']);
    assert.deepEqual(stageOf(capital, 'file_splitting').variables.map((v) => v.name), ['page_count']);
  });

  it('every variable says where its value comes from: a function for a built value, none for a value passed as it is', () => {
    for (const stages of [capital, annual]) {
      for (const stage of stages) for (const variable of stage.variables) assert.ok(variable.origin.length > 10, `${stage.purpose}: ${variable.name}`);
    }
    const mapping = stageOf(capital, 'questionnaire_schema_mapping');
    const byName = Object.fromEntries(mapping.variables.map((v) => [v.name, v]));
    assert.equal(byName.catalog!.fn, 'catalogLines');
    assert.equal(byName.catalog!.random, undefined);
    assert.equal(byName.token!.fn, 'makeFenceToken');
    assert.equal(byName.token!.random, true);
    assert.equal(byName.tax_year!.fn, undefined);
    assert.notEqual(byName.tax_year!.origin, byName.catalog!.origin);
    assert.equal(stageOf(capital, 'file_splitting').variables[0]!.fn, undefined);
    assert.deepEqual(
      stageOf(annual, 'file_classification').variables.map((v) => [v.name, v.fn]),
      [
        ['documents', 'classificationDocumentLines'],
        ['tax_year', undefined],
        ['document_types', 'documentTypesBlock'],
        ['holdings_types', 'institutionBoundTypeKeys'],
        ['employer_types', 'employerBoundTypeKeys'],
      ],
    );
  });

  it('every text carries an example of each of its variables, built for this agent type', () => {
    const mapping = stageOf(capital, 'questionnaire_schema_mapping');
    assert.equal(mapping.exampleTaxYear, 2025);
    const examples = mapping.texts[0]!.examples;
    assert.deepEqual(Object.keys(examples).sort(), ['catalog', 'tax_year', 'token']);
    assert.equal(examples.tax_year, '2025');
    assert.match(examples.token!, /^[0-9a-f]{8}$/);
    // One line per document type of the catalog, each starting with the key of the type.
    const catalog = profileFor('declaration_of_capital')!.catalog;
    for (const type of catalog) assert.ok(`\n${examples.catalog}`.includes(`\n- ${type.key}: `), type.key);
    assert.ok(examples.catalog!.includes('31.12.2025'));
    assert.ok(!examples.catalog!.includes('{{tax_year}}'));
    assert.equal(stageOf(capital, 'file_splitting').texts[0]!.examples.page_count, '7');
    // The file text of the injection stage has no variable, so no example.
    assert.deepEqual(stageOf(capital, 'injection_detection_llm').texts[1]!.examples, {});
    // The closed type list is the one of the agent type's own catalog.
    const annualTypes = stageOf(annual, 'file_classification').texts[0]!.examples.document_types!;
    assert.ok(annualTypes.includes('"ar_form_106"') && !annualTypes.includes('"mortgage_balance"'));
  });

  it('the file check card: one text per document type of the catalog, in catalog order, then the shared instructions', () => {
    for (const agentType of AGENT_TYPES) {
      const stage = stageOf(describeAgentTypeStagesStatic(agentType, NOW), 'file_content_extraction');
      const catalog = profileFor(agentType)!.catalog;
      assert.equal(stage.textChoice, 'documentType', agentType);
      assert.deepEqual(stage.texts.map((t) => t.id), [...catalog.map((t) => t.key), 'generic'], agentType);
      assert.deepEqual(stage.texts.slice(0, -1).map((t) => t.title), catalog.map((t) => t.shortNameHe), agentType);
      const shared = stage.texts.at(-1)!;
      assert.equal(shared.systemPrompt, GENERIC_DOCUMENT_TYPE.prompt);
      assert.equal(shared.usesShared, undefined);
      assert.equal(shared.title, undefined);
    }
  });

  it('the mortgage text of the file check: its own instructions, four variables with examples, its own answer form', () => {
    const stage = stageOf(capital, 'file_content_extraction');
    const mortgage = stage.texts.find((t) => t.id === 'mortgage_balance')!;
    assert.equal(mortgage.systemPrompt, DOCUMENT_TYPES.find((spec) => spec.key === 'mortgage_balance')!.prompt);
    assert.equal(mortgage.usesShared, undefined);
    assert.deepEqual(stage.variables.map((v) => v.name), ['expected_name', 'expected_description', 'paper_context', 'tax_year']);
    assert.deepEqual(stage.variables.map((v) => v.fn), [undefined, 'expectedDescription', 'paperContext', undefined]);
    const seed = catalogSeedRows(2025, profileFor('declaration_of_capital')!.catalog).find((row) => row.typeKey === 'mortgage_balance')!;
    assert.equal(mortgage.examples.expected_name, seed.name);
    assert.ok(mortgage.examples.expected_name!.includes('2025'));
    assert.equal(mortgage.examples.expected_description, seed.description);
    assert.equal(mortgage.examples.paper_context, null);
    assert.equal(mortgage.examples.tax_year, '2025');
    const properties = (mortgage.schema as { properties: Record<string, unknown> }).properties;
    assert.ok('principal_balance' in properties);
    // A type with papers: the example item stands for its first paper.
    const realEstate = stage.texts.find((t) => t.id === 'real_estate')!;
    assert.ok(realEstate.examples.paper_context!.includes(profileFor('declaration_of_capital')!.catalog.find((t) => t.key === 'real_estate')!.papers![0]!.shortNameHe));
    assert.ok(!('principal_balance' in (realEstate.schema as { properties: Record<string, unknown> }).properties));
  });

  it('an annual report type has no instructions of its own: its text is the shared instructions, marked so', () => {
    const stage = stageOf(annual, 'file_content_extraction');
    for (const text of stage.texts.slice(0, -1)) {
      assert.equal(text.usesShared, true, text.id);
      assert.equal(text.systemPrompt, GENERIC_DOCUMENT_TYPE.prompt, text.id);
    }
    const form106 = stage.texts.find((t) => t.id === 'ar_form_106')!;
    const seed = catalogSeedRows(2025, profileFor('annual_report_assistant')!.catalog).find((row) => row.typeKey === 'ar_form_106')!;
    assert.equal(form106.examples.expected_name, seed.name);
    assert.equal(form106.examples.paper_context, null);
  });

  it('a text of the file check, filled with a list item, is the system instructions of the file_content_extraction call', () => {
    for (const agentType of AGENT_TYPES) {
      const stage = stageOf(describeAgentTypeStagesStatic(agentType, NOW), 'file_content_extraction');
      for (const text of stage.texts) {
        const typeKey = text.id === 'generic' ? null : text.id;
        const doc = { name: 'שם הפריט', description: typeKey ? 'תיאור הפריט' : null, type_key: typeKey, paper_key: typeKey === 'real_estate' ? 'purchase_contract' : null };
        const sent = fillExtractionPrompt(documentTypeSpec(typeKey), doc, 2025);
        assert.ok(isFilled(text.systemPrompt.trimEnd(), sent), `${agentType}: ${text.id}`);
        assert.deepEqual(namesIn(sent), [], `${agentType}: ${text.id}`);
        assert.deepEqual(text.schema, documentTypeSpec(typeKey).jsonSchema, `${agentType}: ${text.id}`);
      }
    }
  });
});
