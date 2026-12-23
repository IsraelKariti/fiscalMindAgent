import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';

// openspec `admin-agent-type-page`, "The screen has a documents tab": the tab is
// fed by describeAgentTypeDocuments, which reads the catalog and the document
// type modules the file check itself reads.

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

const { describeAgentTypeDocuments } = await import('../src/agents/shared/agentTypeDocuments.js');
const { profileFor } = await import('../src/agents/shared/collectorProfile.js');
const { DOCUMENT_TYPES, GENERIC_DOCUMENT_TYPE } = await import('../src/agents/declarationOfCapital/documentTypes/index.js');
const { EXTRACTION_PLACEHOLDER_MEANINGS } = await import('../src/agents/declarationOfCapital/documentTypes/types.js');
const { buildExtractionCall, paperContext } = await import('../src/agents/declarationOfCapital/extractionCall.js');

const capital = describeAgentTypeDocuments('declaration_of_capital')!;
const annual = describeAgentTypeDocuments('annual_report_assistant')!;

/** The names of the `{{name}}` variables a text holds. */
const namesIn = (text: string): string[] => [...text.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)].map((m) => m[1]!);

describe('describeAgentTypeDocuments', () => {
  it('an unknown agent type has no answer', () => {
    assert.equal(describeAgentTypeDocuments('no_such_type'), undefined);
  });

  it('the capital declaration: one entry per catalog type in catalog order, each with its own instructions', () => {
    assert.deepEqual(capital.types.map((t) => t.key), profileFor('declaration_of_capital')!.catalog.map((t) => t.key));
    for (const type of capital.types) {
      const spec = DOCUMENT_TYPES.find((s) => s.key === type.key);
      assert.ok(spec, `${type.key} has no module`);
      assert.equal(type.prompt, spec.prompt, type.key);
      assert.ok(type.name && type.itemName && type.description, type.key);
    }
  });

  it('the mortgage entry: its catalog texts, its two fields, no papers', () => {
    const mortgage = capital.types.find((t) => t.key === 'mortgage_balance')!;
    assert.equal(mortgage.name, 'משכנתא');
    assert.ok(mortgage.itemName.includes('{{tax_year}}'));
    assert.ok(mortgage.hint && mortgage.hint.length > 20);
    assert.deepEqual(mortgage.papers, []);
    assert.deepEqual(mortgage.fields, [
      { key: 'loan_number', label: 'מספר הלוואה/תיק', kind: 'text', required: false },
      { key: 'principal_balance', label: 'יתרת המשכנתא ליום 31.12', kind: 'number', required: true, min: 0 },
    ]);
  });

  it('the real estate entry lists its papers in catalog order, each with its guidance', () => {
    const realEstate = capital.types.find((t) => t.key === 'real_estate')!;
    const catalogPapers = profileFor('declaration_of_capital')!.catalog.find((t) => t.key === 'real_estate')!.papers!;
    assert.deepEqual(realEstate.papers.map((p) => p.key), catalogPapers.map((p) => p.key));
    assert.equal(realEstate.papers[0]!.key, 'purchase_contract');
    assert.equal(realEstate.papers[0]!.name, 'חוזה רכישה');
    assert.ok(realEstate.papers[0]!.hint);
  });

  it('the annual report: its own catalog, and every type uses the shared instructions', () => {
    assert.deepEqual(annual.types.map((t) => t.key), profileFor('annual_report_assistant')!.catalog.map((t) => t.key));
    for (const type of annual.types) {
      assert.equal(type.prompt, null, type.key);
      assert.deepEqual(type.fields, [], type.key);
      assert.ok(type.name && type.itemName && type.description, type.key);
    }
    assert.ok(!annual.types.some((t) => capital.types.some((c) => c.key === t.key)));
  });

  it('the shared instructions are the generic module, on both agent types', () => {
    for (const d of [capital, annual]) assert.deepEqual(d.shared, { key: 'generic', prompt: GENERIC_DOCUMENT_TYPE.prompt });
  });

  it('the instructions shown, filled per list item, are the system instructions the call sends', () => {
    const cases = [
      { typeKey: 'mortgage_balance', paperKey: null },
      { typeKey: 'real_estate', paperKey: 'purchase_contract' },
    ];
    for (const { typeKey, paperKey } of cases) {
      const shown = capital.types.find((t) => t.key === typeKey)!.prompt!;
      const doc = { name: 'שם הפריט', description: 'תיאור הפריט', type_key: typeKey, paper_key: paperKey };
      const filled = shown
        .replace('{{expected_name}}', doc.name)
        .replace('{{expected_description}}', doc.description)
        .replace('{{paper_context}}', paperContext(paperKey))
        .replaceAll('{{tax_year}}', '2025')
        .trimEnd();
      const call = buildExtractionCall({ doc, bytes: Buffer.from('x'), contentType: 'application/pdf', filename: 'a.pdf', taxYear: 2025 });
      assert.equal(call.systemInstruction, filled, typeKey);
    }
    // A list item with no catalog type is sent the shared instructions.
    const adHoc = { name: 'שם הפריט', description: null, type_key: null };
    const call = buildExtractionCall({ doc: adHoc, bytes: Buffer.from('x'), contentType: 'application/pdf', filename: 'a.pdf', taxYear: 2025 });
    const filled = capital.shared.prompt
      .replace('{{expected_name}}', adHoc.name)
      .replace('{{expected_description}}', '(ללא תיאור)')
      .replace('{{paper_context}}', '')
      .replaceAll('{{tax_year}}', '2025')
      .trimEnd();
    assert.equal(call.systemInstruction, filled);
  });

  it('the mortgage entry: who reads its description and its recognition guidance', () => {
    const stagesOf = (readers: typeof capital.readers.description) => readers.flatMap((r) => (r.kind === 'stage' ? [`${r.purpose} ${r.via}`] : []));
    const codeSteps = (readers: typeof capital.readers.description) => readers.filter((r) => r.kind === 'code');
    assert.deepEqual(stagesOf(capital.readers.description), ['questionnaire_schema_mapping {{catalog}}', 'file_classification {{documents}}', 'planner DOCUMENT TYPE REQUIREMENTS']);
    assert.equal(codeSteps(capital.readers.description).length, 2);
    for (const step of codeSteps(capital.readers.description)) assert.ok(step.kind === 'code' && step.label.length > 10);
    assert.deepEqual(stagesOf(capital.readers.hint), ['file_classification {{documents}}']);
    assert.equal(codeSteps(capital.readers.hint).length, 0);
    assert.deepEqual(stagesOf(capital.readers.itemName), ['questionnaire_schema_mapping {{catalog}}', 'file_classification {{document_types}}']);
    // Every stage reader carries the Hebrew name of its stage.
    const first = capital.readers.description[0]!;
    assert.ok(first.kind === 'stage' && first.name === 'מיפוי השאלון לרשימת המסמכים');
    // The file check instructions of the mortgage type hold the whole description as fixed text, not the whole guidance.
    const mortgage = capital.types.find((t) => t.key === 'mortgage_balance')!;
    assert.deepEqual(mortgage.fixedCopy, { description: true, hint: false });
    assert.ok(mortgage.prompt!.includes(mortgage.description));
  });

  it('the papers of a type: read by the questionnaire mapping, the file classification, the file check and the planner list, each once', () => {
    const readers = capital.readers.papers.map((r) => (r.kind === 'stage' ? `${r.purpose} ${r.via}` : 'code'));
    assert.deepEqual(readers, [
      'questionnaire_schema_mapping {{catalog}}',
      'file_classification {{documents}}',
      'file_classification {{document_types}}',
      'file_content_extraction {{paper_context}}',
      'planner REQUIRED DOCUMENTS',
    ]);
  });

  it('the annual report: no reader is the questionnaire mapping, and no type has a fixed copy', () => {
    for (const readers of Object.values(annual.readers)) {
      assert.ok(!readers.some((r) => r.kind === 'stage' && r.purpose === 'questionnaire_schema_mapping'));
    }
    assert.deepEqual(
      annual.readers.description.flatMap((r) => (r.kind === 'stage' ? [`${r.purpose} ${r.via}`] : [])),
      ['file_classification {{documents}}', 'planner DOCUMENT TYPE REQUIREMENTS'],
    );
    for (const type of annual.types) assert.deepEqual(type.fixedCopy, { description: false, hint: false }, type.key);
  });

  it('every variable of every module prompt has a meaning', () => {
    for (const spec of [...DOCUMENT_TYPES, GENERIC_DOCUMENT_TYPE]) {
      for (const name of namesIn(spec.prompt)) assert.ok(EXTRACTION_PLACEHOLDER_MEANINGS[name], `${spec.key}: {{${name}}} has no meaning`);
    }
  });

  it('the variables are exactly those the texts of the answer hold, each with a meaning', () => {
    for (const d of [capital, annual]) {
      const texts = [
        ...d.types.flatMap((t) => [t.prompt ?? '', t.itemName, t.description, t.hint ?? '', ...t.papers.map((p) => p.hint ?? '')]),
        d.shared.prompt,
      ];
      assert.deepEqual([...d.variables.map((v) => v.name)].sort(), [...new Set(texts.flatMap(namesIn))].sort(), d.agentType);
      for (const v of d.variables) assert.ok(v.meaning.length > 0, `${d.agentType}: {{${v.name}}}`);
    }
    assert.deepEqual(capital.variables.map((v) => v.name), ['expected_name', 'expected_description', 'paper_context', 'tax_year']);
  });
});
