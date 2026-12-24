import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// openspec `admin-agent-type-page`, "The screen has a functions tab": the tab is
// fed by describeAgentTypeFunctions, which reads the list of variable sources
// the stages tab reads (stageVariables.ts).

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

const { describeAgentTypeFunctions } = await import('../src/agents/shared/agentTypeFunctions.js');
const { describeAgentTypeStagesStatic } = await import('../src/agents/shared/agentTypeStages.js');
const { profileFor } = await import('../src/agents/shared/collectorProfile.js');
const { readFileSync } = await import('node:fs');

// The examples are built for the last tax year that ended: 2025 at this date.
const NOW = new Date('2026-06-01T09:00:00Z');
const capital = describeAgentTypeFunctions('declaration_of_capital', NOW);
const annual = describeAgentTypeFunctions('annual_report_assistant', NOW);
const fnOf = (functions: typeof capital, name: string) => functions.functions.find((f) => f.name === name);

describe('describeAgentTypeFunctions', () => {
  it('the declaration of capital has nine functions, in the order of the stages and of their variables', () => {
    assert.equal(capital.agentType, 'declaration_of_capital');
    assert.equal(capital.exampleTaxYear, 2025);
    assert.deepEqual(
      capital.functions.map((f) => f.name),
      ['makeFenceToken', 'catalogLines', 'judgmentQuestionLines', 'classificationDocumentLines', 'documentTypesBlock', 'institutionBoundTypeKeys', 'employerBoundTypeKeys', 'expectedDescription', 'paperContext'],
    );
  });

  it('the annual report runs no questionnaire mapping, so it has no catalogLines', () => {
    assert.ok(fnOf(capital, 'catalogLines'));
    assert.equal(fnOf(annual, 'catalogLines'), undefined);
    assert.deepEqual(
      annual.functions.map((f) => f.name),
      ['makeFenceToken', 'judgmentQuestionLines', 'classificationDocumentLines', 'documentTypesBlock', 'institutionBoundTypeKeys', 'employerBoundTypeKeys', 'expectedDescription', 'paperContext'],
    );
  });

  it('the function of the random code is one entry, used by three stages of the declaration of capital and by two of the annual report', () => {
    const token = fnOf(capital, 'makeFenceToken')!;
    assert.equal(capital.functions.filter((f) => f.name === 'makeFenceToken').length, 1);
    assert.deepEqual(
      token.usedBy.map((u) => [u.purpose, u.variable]),
      [
        ['injection_detection_llm', 'token'],
        ['questionnaire_schema_mapping', 'token'],
        ['message_judge', 'token'],
      ],
    );
    assert.equal(token.random, true);
    assert.match(token.example!, /^[0-9a-f]{8}$/);
    assert.deepEqual(token.reads.map((r) => r.key), ['nothing']);
    assert.deepEqual(fnOf(annual, 'makeFenceToken')!.usedBy.map((u) => u.purpose), ['injection_detection_llm', 'message_judge']);
  });

  it('every entry names its users with the Hebrew name of the stage, its reads with a label, its file and its code', () => {
    for (const functions of [capital, annual]) {
      const stageNames = Object.fromEntries(describeAgentTypeStagesStatic(functions.agentType, NOW).map((stage) => [stage.purpose, stage.name]));
      for (const fn of functions.functions) {
        assert.ok(fn.note.length > 20, fn.name);
        assert.ok(fn.usedBy.length >= 1, fn.name);
        for (const user of fn.usedBy) assert.equal(user.stageName, stageNames[user.purpose], fn.name);
        assert.ok(fn.reads.length >= 1, fn.name);
        for (const read of fn.reads) assert.ok(read.label.length > 5, `${fn.name}: ${read.key}`);
        assert.ok(fn.code.length > 100 && fn.code.includes(`export function ${fn.name}(`), fn.name);
        // The code shown is the file of the function, as it is written.
        assert.equal(fn.code, readFileSync(new URL(`../${fn.file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n').trimEnd(), fn.name);
      }
    }
  });

  it('every user of a function is a variable its stage card shows with that function', () => {
    for (const functions of [capital, annual]) {
      const stages = describeAgentTypeStagesStatic(functions.agentType, NOW);
      const shown = stages.flatMap((stage) => stage.variables.flatMap((v) => (v.fn ? [`${v.fn} ${stage.purpose} ${v.name}`] : [])));
      const listed = functions.functions.flatMap((fn) => fn.usedBy.map((u) => `${fn.name} ${u.purpose} ${u.variable}`));
      assert.deepEqual([...listed].sort(), [...shown].sort(), functions.agentType);
    }
  });

  it('catalogLines: its example is the value the stage card shows, one line per document type', () => {
    const fn = fnOf(capital, 'catalogLines')!;
    const mapping = describeAgentTypeStagesStatic('declaration_of_capital', NOW).find((stage) => stage.purpose === 'questionnaire_schema_mapping')!;
    assert.equal(fn.example, mapping.texts[0]!.examples.catalog);
    assert.equal(fn.exampleType, undefined);
    for (const type of profileFor('declaration_of_capital')!.catalog) assert.ok(`\n${fn.example}`.includes(`\n- ${type.key}: `), type.key);
    assert.deepEqual(fn.reads.map((r) => r.key), ['list.items', 'catalog.itemName', 'catalog.description', 'catalog.paperName', 'catalog.marks']);
  });

  it('a function of the file check names the document type of its example', () => {
    // The first type of the catalog that gives a value: the first type with papers.
    const paper = fnOf(capital, 'paperContext')!;
    const withPapers = profileFor('declaration_of_capital')!.catalog.find((type) => type.papers?.length)!;
    assert.deepEqual(paper.exampleType, { key: withPapers.key, name: withPapers.shortNameHe });
    assert.ok(paper.example!.includes(withPapers.papers![0]!.shortNameHe));
    const description = fnOf(capital, 'expectedDescription')!;
    const first = profileFor('declaration_of_capital')!.catalog[0]!;
    assert.deepEqual(description.exampleType, { key: first.key, name: first.shortNameHe });
    // No type of the annual report has papers: the value is empty for every type.
    const annualPaper = fnOf(annual, 'paperContext')!;
    assert.equal(annualPaper.example, null);
    assert.equal(annualPaper.exampleType, undefined);
  });

  it('the examples follow the agent type: the type keys of its own catalog', () => {
    assert.ok(fnOf(capital, 'institutionBoundTypeKeys')!.example!.includes('"bank_balance"'));
    assert.ok(!fnOf(annual, 'institutionBoundTypeKeys')!.example!.includes('"bank_balance"'));
    assert.ok(fnOf(annual, 'documentTypesBlock')!.example!.includes('"ar_form_106"'));
  });
});
