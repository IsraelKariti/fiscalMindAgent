import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// openspec `document-extraction`, "A mortgage balance may be read from a bank
// account report": a report of the client's bank account that shows the
// mortgage is enough for the mortgage item. The old rule ("the mortgage is not
// part of the balances confirmation, a separate confirmation is needed") was
// written in six texts that four stages read. This test holds every one of
// those texts to the new rule, so one copy cannot go back alone.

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

const { profileFor } = await import('../src/agents/shared/collectorProfile.js');
const { CAPITAL_DOCUMENT_CATALOG } = await import('../src/agents/declarationOfCapital/catalog.js');
const { documentTypeSpec } = await import('../src/agents/declarationOfCapital/documentTypes/index.js');
const { fillExtractionPrompt } = await import('../src/agents/declarationOfCapital/extractionCall.js');
const { FORM_INTAKE_PROMPT } = await import('../src/agents/declarationOfCapital/formIntakeCall.js');
const { buildSystemPrompt } = await import('../src/agents/declarationOfCapital/prompt.js');
const { catalogLines } = await import('../src/agents/declarationOfCapital/promptValues/catalogLines.js');
const { classificationDocumentLines } = await import('../src/agents/declarationOfCapital/promptValues/classificationDocumentLines.js');

const YEAR = 2025;
const NOW = new Date('2026-03-01T10:00:00Z');
const capital = profileFor('declaration_of_capital')!;

const catalogType = (key: string) => {
  const type = CAPITAL_DOCUMENT_CATALOG.find((t) => t.key === key);
  assert.ok(type, key);
  return type;
};
const filled = (text: string): string => text.replaceAll('{{tax_year}}', String(YEAR));

/** The file check instructions of one type, for a list item that carries the catalog texts of the type. */
function fileCheckInstructions(typeKey: string): string {
  const type = catalogType(typeKey);
  return fillExtractionPrompt(documentTypeSpec(typeKey), { name: filled(type.nameHe), description: filled(type.descriptionHe), type_key: typeKey, paper_key: null }, YEAR);
}

/** Every text of the declaration of capital that names the mortgage rule, as the stage sends it. */
const STAGE_TEXTS: Record<string, string> = {
  'file_content_extraction, mortgage type': fileCheckInstructions('mortgage_balance'),
  'file_content_extraction, bank type': fileCheckInstructions('bank_balance'),
  // The classifier reads the texts of a type in the line of a list item of that type.
  'file_classification, list item lines': classificationDocumentLines(
    ['bank_balance', 'mortgage_balance'].map((key) => ({ id: `item-${key}`, name: filled(catalogType(key).nameHe), description: null, type_key: key, paper_key: null })),
    YEAR,
    capital.dateRuleHe,
  ),
  questionnaire_schema_mapping: FORM_INTAKE_PROMPT.replace(
    '{{catalog}}',
    catalogLines(
      capital.catalog.map((type, i) => ({ id: `item-${i}`, typeKey: type.key, multiInstance: type.multiInstance })),
      YEAR,
    ),
  ),
  'planner, system prompt': buildSystemPrompt(YEAR, NOW, capital),
};

/** Parts of the old rule: a bank report never covers a mortgage, a separate confirmation is always needed. */
const OLD_RULE = ['נדרש לה אישור נפרד', 'אינו מכסה אותה', 'נדרש אישור משכנתא נפרד', 'אינה כלולה באישור'];

describe('a bank account report that shows the mortgage is enough for the mortgage item', () => {
  it('no stage text of the declaration of capital carries the old rule', () => {
    for (const [name, text] of Object.entries(STAGE_TEXTS)) {
      for (const phrase of OLD_RULE) assert.ok(!text.includes(phrase), `${name} still says "${phrase}"`);
    }
  });

  it('every stage text names the housing loans of an account report', () => {
    for (const [name, text] of Object.entries(STAGE_TEXTS)) assert.ok(text.includes('הלוואות לדיור'), name);
  });

  it('the catalog texts of the two types carry the new rule and not the old one', () => {
    for (const key of ['mortgage_balance', 'bank_balance']) {
      const type = catalogType(key);
      for (const text of [type.descriptionHe, type.analysisHintHe ?? '']) {
        for (const phrase of OLD_RULE) assert.ok(!text.includes(phrase), `${key} still says "${phrase}"`);
      }
    }
    assert.ok(catalogType('mortgage_balance').descriptionHe.includes('אין צורך באישור משכנתא נפרד'));
    assert.ok(catalogType('bank_balance').descriptionHe.includes('והמשכנתא של החשבון'));
  });

  it('the file check of the mortgage type takes the balance of an account report and says what the file is', () => {
    const spec = documentTypeSpec('mortgage_balance');
    const balanceLine = spec.prompt.split('\n').find((line) => line.startsWith('- principal_balance:'));
    assert.ok(balanceLine, 'the line of principal_balance');
    assert.ok(balanceLine.includes('באישור יתרות או דוח של חשבון הבנק'), 'the balance of an account report');
    assert.ok(balanceLine.includes('ריבית והפרשי הצמדה'), 'a balance with interest is taken as printed');
    assert.ok(balanceLine.includes('הלוואות שאינן לדיור'), 'another loan is not the mortgage');
    assert.ok(spec.prompt.includes('כשהוא אישור או דוח של חשבון הבנק, ציין גם זאת ב-actual_kind'));
    // The key stays; the label no longer says "principal".
    assert.deepEqual(
      spec.fields.map((f) => [f.key, f.labelHe, f.required]),
      [
        ['loan_number', 'מספר הלוואה/תיק', false],
        ['principal_balance', 'יתרת המשכנתא ליום 31.12', true],
      ],
    );
  });

  it('the questionnaire mapping still makes the mortgage its own list item', () => {
    assert.ok(FORM_INTAKE_PROMPT.includes('המשכנתא היא שורה נפרדת משורת חשבון הבנק'));
  });

  it('the planner is told to tie the bank file to the mortgage item and to ask for nothing more', () => {
    const text = STAGE_TEXTS['planner, system prompt']!;
    assert.ok(text.includes('שייך אותו גם אליה ב-`attach_received_file_to_required_document`'));
    assert.ok(text.includes('ואל תבקש אישור משכנתא נפרד'));
    assert.ok(text.includes(`ליום 31.12.${YEAR} - לפי ה-content analysis של הקובץ`), 'the tax year is filled in');
  });

  it('the annual report agent has no mortgage rule', () => {
    const annual = profileFor('annual_report_assistant')!;
    assert.ok(!annual.catalog.some((type) => type.key === 'mortgage_balance'));
    assert.ok(!buildSystemPrompt(YEAR, NOW, annual).includes('הלוואות לדיור'));
  });
});
