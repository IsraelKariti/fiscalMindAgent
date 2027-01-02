import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// openspec `admin-agent-type-page`, "A stage variable shows where its value
// comes from" and "A catalog text names who reads it": the list of variable
// sources (stageVariables.ts) is what the stages tab, the functions tab and the
// readers lines of the documents tab are built from. This test holds that list
// to the code: every variable of every shown text has an entry, every example
// fills its text, and what a function is declared to read is what its value
// really holds.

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

const { CATALOG_TEXT_SOURCES, OTHER_CATALOG_READERS, READ_SOURCE_LABELS, STAGE_VARIABLES, catalogTextReaders, stageVariableSource } = await import(
  '../src/agents/shared/stageVariables.js'
);
const { describeAgentTypeStagesStatic } = await import('../src/agents/shared/agentTypeStages.js');
const { llmStagesOfAgentType, profileFor } = await import('../src/agents/shared/collectorProfile.js');
const { loadValueSource } = await import('../src/agents/shared/promptFile.js');
const { makeFenceToken } = await import('../src/agents/shared/promptValues/makeFenceToken.js');
const { judgmentQuestionLines } = await import('../src/agents/shared/promptValues/judgmentQuestionLines.js');
const { MESSAGE_JUDGMENTS } = await import('../src/agents/shared/messageJudgments.js');
const { catalogSeedRows } = await import('../src/agents/declarationOfCapital/catalog.js');
const { DOCUMENTS_SECTION, TYPE_REQUIREMENTS_SECTION, buildDocumentsSection, buildTypeRequirementsSection } = await import('../src/agents/declarationOfCapital/prompt.js');
const { planFetchedRows } = await import('../src/agents/declarationOfCapital/documentFetch/fetchedRows.js');
const { getProviderSpec } = await import('../src/agents/declarationOfCapital/documentFetch/providers.js');
const { catalogLines } = await import('../src/agents/declarationOfCapital/promptValues/catalogLines.js');
const { classificationDocumentLines } = await import('../src/agents/declarationOfCapital/promptValues/classificationDocumentLines.js');
const { documentTypesBlock } = await import('../src/agents/declarationOfCapital/promptValues/documentTypesBlock.js');
const { employerBoundTypeKeys } = await import('../src/agents/declarationOfCapital/promptValues/employerBoundTypeKeys.js');
const { expectedDescription } = await import('../src/agents/declarationOfCapital/promptValues/expectedDescription.js');
const { institutionBoundTypeKeys } = await import('../src/agents/declarationOfCapital/promptValues/institutionBoundTypeKeys.js');
const { paperContext } = await import('../src/agents/declarationOfCapital/promptValues/paperContext.js');

type Profile = NonNullable<ReturnType<typeof profileFor>>;
type CatalogSource = (typeof CATALOG_TEXT_SOURCES)[number];

const AGENT_TYPES = ['declaration_of_capital', 'annual_report_assistant', 'capital_declaration_formless'] as const;
const YEAR = 2025;
const NOW = new Date('2026-06-01T09:00:00Z');
const profiles: Profile[] = AGENT_TYPES.map((agentType) => profileFor(agentType)!);

/** The names of the `{{name}}` variables a text holds. */
const namesIn = (text: string): string[] => [...text.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)].map((m) => m[1]!);

/** Every function of the list, once, by name. */
const FUNCTIONS = new Map(
  Object.values(STAGE_VARIABLES)
    .flatMap((variables) => variables ?? [])
    .flatMap((variable) => (variable.fn ? [[variable.fn.name, variable.fn] as const] : [])),
);

/**
 * The list items the functions run on here: one item per document type and one
 * more per paper of a type, each with a made-up name and description, so a
 * catalog text found in a value was put there by the function, not by the item.
 */
function madeUpItems(profile: Profile): { id: string; name: string; description: string; type_key: string; paper_key: string | null }[] {
  let n = 0;
  const item = (typeKey: string, paperKey: string | null) => ({ id: `item-${++n}`, name: `שם בדוי ${n}`, description: `תיאור בדוי ${n}`, type_key: typeKey, paper_key: paperKey });
  return profile.catalog.flatMap((type) => [item(type.key, null), ...(type.papers ?? []).map((paper) => item(type.key, paper.key))]);
}

/** What every function returns for the made-up list of one agent type; a new function needs a line here. */
const VALUES: Record<string, (profile: Profile) => string> = {
  makeFenceToken: () => makeFenceToken(),
  // The same list for every agent type: the questions of the message judge.
  judgmentQuestionLines: () => judgmentQuestionLines(MESSAGE_JUDGMENTS),
  catalogLines: (profile) =>
    catalogLines(
      profile.catalog.map((type, i) => ({ id: `item-${i}`, typeKey: type.key, multiInstance: type.multiInstance })),
      YEAR,
    ),
  classificationDocumentLines: (profile) => classificationDocumentLines(madeUpItems(profile), YEAR, profile.dateRuleHe),
  documentTypesBlock: (profile) => documentTypesBlock(profile.catalog, YEAR),
  institutionBoundTypeKeys: (profile) => institutionBoundTypeKeys(profile.catalog),
  employerBoundTypeKeys: (profile) => employerBoundTypeKeys(profile.catalog),
  expectedDescription: (profile) =>
    madeUpItems(profile)
      .map((doc) => expectedDescription(doc))
      .join('\n'),
  paperContext: (profile) =>
    madeUpItems(profile)
      .map((doc) => paperContext(doc.paper_key))
      .join('\n'),
};

const filled = (text: string): string => text.replaceAll('{{tax_year}}', String(YEAR));

/**
 * The texts of one catalog text kind in a catalog: one entry per document type
 * (or per paper) that has the text, each with the forms the code may write it
 * in. A paper name is short, so it is looked for in the forms the functions
 * write it in. A text that is also a part of a catalog text of another kind (an
 * item name that a description repeats) tells nothing and is left out.
 */
function catalogTexts(profile: Profile, source: CatalogSource): string[][] {
  const papers = profile.catalog.flatMap((type) => type.papers ?? []);
  const whole = (texts: (string | undefined)[]): string[][] => texts.filter((text): text is string => !!text).map((text) => [text]);
  const texts: Record<CatalogSource, string[][]> = {
    'catalog.itemName': whole(profile.catalog.map((type) => filled(type.nameHe))),
    'catalog.description': whole(profile.catalog.map((type) => filled(type.descriptionHe))),
    'catalog.hint': whole(profile.catalog.map((type) => type.analysisHintHe)),
    'catalog.paperName': papers.map((paper) => [`${paper.key} = ${paper.shortNameHe}`, `${paper.key}" = ${paper.shortNameHe}`, `נייר: ${paper.shortNameHe}`, `הנייר המצופה: ${paper.shortNameHe}`]),
    'catalog.paperHint': whole(papers.map((paper) => paper.analysisHintHe)),
  };
  const others = CATALOG_TEXT_SOURCES.filter((other) => other !== source).flatMap((other) => texts[other].flat());
  return texts[source].filter((forms) => !forms.some((form) => others.some((other) => other.includes(form))));
}

describe('the list of stage variable sources', () => {
  it('every variable of every shown text of both agent types has an entry, with a source line', () => {
    for (const agentType of AGENT_TYPES) {
      for (const stage of describeAgentTypeStagesStatic(agentType, NOW)) {
        for (const name of new Set(stage.texts.flatMap((text) => namesIn(text.systemPrompt)))) {
          const source = stageVariableSource(stage.purpose, name);
          assert.ok(source, `${agentType} / ${stage.purpose}: {{${name}}} has no entry`);
          assert.ok(source.originHe.length > 10, name);
        }
      }
    }
  });

  it('no entry is left for a variable that no text holds', () => {
    const used = new Set(
      AGENT_TYPES.flatMap((agentType) => describeAgentTypeStagesStatic(agentType, NOW).flatMap((stage) => stage.texts.flatMap((text) => namesIn(text.systemPrompt).map((name) => `${stage.purpose}.${name}`)))),
    );
    for (const [purpose, variables] of Object.entries(STAGE_VARIABLES)) {
      for (const variable of variables ?? []) assert.ok(used.has(`${purpose}.${variable.name}`), `${purpose}.${variable.name}`);
    }
  });

  it('every function has a name that is its file name, a Hebrew note, a reads list with labels, and the code of its file', () => {
    assert.deepEqual([...FUNCTIONS.keys()].sort(), Object.keys(VALUES).sort());
    for (const fn of FUNCTIONS.values()) {
      assert.ok(fn.file.endsWith(`/promptValues/${fn.name}.ts`), fn.name);
      assert.ok(fn.noteHe.length > 20, fn.name);
      assert.ok(fn.reads.length >= 1, fn.name);
      for (const key of fn.reads) assert.ok(READ_SOURCE_LABELS[key], `${fn.name}: ${key}`);
      assert.ok(fn.code.includes(`export function ${fn.name}(`), fn.name);
      assert.ok(!fn.code.includes('\r'), fn.name);
    }
  });

  it('a function whose file is missing stops the load', () => {
    assert.throws(() => loadValueSource(new URL('../src/agents/shared/promptValues/noSuchFunction.ts', import.meta.url)), /ENOENT/);
  });

  it('the examples of a stage fill its instructions: no {{name}} is left, for both agent types', () => {
    for (const agentType of AGENT_TYPES) {
      for (const stage of describeAgentTypeStagesStatic(agentType, NOW)) {
        if (stage.shownOn) continue;
        for (const text of stage.texts) {
          assert.deepEqual(Object.keys(text.examples).sort(), [...new Set(namesIn(text.systemPrompt))].sort(), `${agentType} / ${stage.purpose} / ${text.id}`);
          let sent = text.systemPrompt;
          for (const [name, example] of Object.entries(text.examples)) sent = sent.replaceAll(`{{${name}}}`, example ?? '');
          assert.deepEqual(namesIn(sent), [], `${agentType} / ${stage.purpose} / ${text.id}`);
        }
        assert.equal(stage.exampleTaxYear, YEAR);
      }
    }
  });

  it('an example is built for the last tax year that ended', () => {
    const stages = describeAgentTypeStagesStatic('declaration_of_capital', new Date('2028-03-01T09:00:00Z'));
    const mapping = stages.find((stage) => stage.purpose === 'questionnaire_schema_mapping')!;
    assert.equal(mapping.exampleTaxYear, 2027);
    assert.equal(mapping.texts[0]!.examples.tax_year, '2027');
    assert.ok(mapping.texts[0]!.examples.catalog!.includes('31.12.2027'));
  });
});

describe('what a function is declared to read', () => {
  for (const [name, fn] of FUNCTIONS) {
    it(`${name}: every declared catalog text is in its value, for every type that has it, and no other catalog text is`, () => {
      const values = profiles.map((profile) => ({ profile, value: VALUES[name]!(profile) }));
      for (const source of CATALOG_TEXT_SOURCES) {
        const found = values.flatMap(({ profile, value }) => catalogTexts(profile, source).map((forms) => forms.some((form) => value.includes(form))));
        assert.ok(found.length > 0, `no catalog has a ${source} text to look for`);
        if (fn.reads.includes(source)) assert.ok(found.every(Boolean), `${name} / ${source}: declared, but missing for ${found.filter((f) => !f).length} of ${found.length}`);
        else assert.ok(!found.some(Boolean), `${name} / ${source}: not declared, but found`);
      }
    });
  }

  it('a function that reads the list items carries the made-up item texts; one that does not, carries none', () => {
    for (const [name, fn] of FUNCTIONS) {
      // catalogLines reads the list only to know which types are still open: it shows no item text.
      if (name === 'catalogLines') continue;
      // paperContext reads the paper of the item, not its name.
      if (name === 'paperContext') continue;
      const value = VALUES[name]!(profiles[0]!);
      assert.equal(/(שם|תיאור) בדוי/.test(value), fn.reads.includes('list.items'), name);
    }
    // catalogLines: a type the list has settled gets no line.
    const profile = profiles[0]!;
    const open = profile.catalog.slice(0, 2).map((type, i) => ({ id: `item-${i}`, typeKey: type.key, multiInstance: type.multiInstance }));
    assert.equal(catalogLines(open, YEAR).split('\n- ').length, 2);
    // paperContext: an item with no paper gets an empty value.
    assert.equal(paperContext(null), '');
  });

  it('the date rule of the agent type is in the value of the function that reads the agent type settings', () => {
    for (const [name, fn] of FUNCTIONS) {
      const found = profiles.some((profile) => VALUES[name]!(profile).includes(profile.dateRuleHe.replace('{{tax_year}}', String(YEAR))));
      assert.equal(found, fn.reads.includes('agentType.settings'), name);
    }
  });

  it('the random code is new on every call and is marked random', () => {
    const fn = FUNCTIONS.get('makeFenceToken')!;
    assert.equal(fn.random, true);
    assert.deepEqual(fn.reads, ['nothing']);
    assert.match(makeFenceToken(), /^[0-9a-f]{8}$/);
    assert.notEqual(makeFenceToken(), makeFenceToken());
    for (const other of FUNCTIONS.values()) if (other !== fn) assert.equal(other.random, undefined, other.name);
  });
});

describe('the readers of the catalog texts', () => {
  const readersOf = (agentType: (typeof AGENT_TYPES)[number]) => catalogTextReaders(profileFor(agentType)!, llmStagesOfAgentType(agentType));
  const capital = readersOf('declaration_of_capital');
  const annual = readersOf('annual_report_assistant');
  const stagesOf = (readers: (typeof capital)[CatalogSource]) => readers.flatMap((reader) => (reader.kind === 'stage' ? [`${reader.purpose} ${reader.via}`] : []));
  const codeStepsOf = (readers: (typeof capital)[CatalogSource]) => readers.filter((reader) => reader.kind === 'code').length;

  it('the description of a capital declaration type: the questionnaire mapping, the file classification, the planner section and two code steps', () => {
    assert.deepEqual(stagesOf(capital['catalog.description']), [
      'questionnaire_schema_mapping {{catalog}}',
      'file_classification {{documents}}',
      `planner ${TYPE_REQUIREMENTS_SECTION}`,
    ]);
    assert.equal(codeStepsOf(capital['catalog.description']), 2);
  });

  it('the recognition guidance is read by the file classification only', () => {
    for (const readers of [capital, annual]) {
      assert.deepEqual(stagesOf(readers['catalog.hint']), ['file_classification {{documents}}']);
      assert.equal(codeStepsOf(readers['catalog.hint']), 0);
    }
  });

  it('the item name: the questionnaire mapping and the closed type list of the file classification, and two code steps', () => {
    assert.deepEqual(stagesOf(capital['catalog.itemName']), ['questionnaire_schema_mapping {{catalog}}', 'file_classification {{document_types}}']);
    assert.equal(codeStepsOf(capital['catalog.itemName']), 2);
  });

  it('the paper names are read by four variables and by the document list of the planner', () => {
    assert.deepEqual(stagesOf(capital['catalog.paperName']), [
      'questionnaire_schema_mapping {{catalog}}',
      'file_classification {{documents}}',
      'file_classification {{document_types}}',
      'file_content_extraction {{paper_context}}',
      `planner ${DOCUMENTS_SECTION}`,
    ]);
  });

  it('the annual report runs no questionnaire mapping, so no text names it as a reader', () => {
    for (const source of CATALOG_TEXT_SOURCES) {
      assert.ok(!annual[source].some((reader) => reader.kind === 'stage' && reader.purpose === 'questionnaire_schema_mapping'), source);
    }
    assert.deepEqual(stagesOf(annual['catalog.description']), ['file_classification {{documents}}', `planner ${TYPE_REQUIREMENTS_SECTION}`]);
  });

  it('a stage the agent type does not run is no reader', () => {
    const noClassification = catalogTextReaders(profileFor('declaration_of_capital')!, ['questionnaire_schema_mapping']);
    assert.deepEqual(stagesOf(noClassification['catalog.description']), ['questionnaire_schema_mapping {{catalog}}']);
  });

  it('the other readers really carry the texts they are listed for', () => {
    const profile = profileFor('declaration_of_capital')!;
    const mortgage = profile.catalog.find((type) => type.key === 'mortgage_balance')!;
    const realEstate = profile.catalog.find((type) => type.key === 'real_estate')!;
    const paper = realEstate.papers![0]!;

    // The planner input section DOCUMENT TYPE REQUIREMENTS: the description, and not the guidance.
    const requirements = buildTypeRequirementsSection('tok', YEAR, profile.catalog);
    assert.ok(requirements.includes(filled(mortgage.descriptionHe)));
    assert.ok(!requirements.includes(mortgage.analysisHintHe!));

    // The planner input section REQUIRED DOCUMENTS: the name of the paper an item stands for.
    const now = new Date();
    const row = { id: 'row-1', client_id: 'c1', name: 'שם בדוי', description: null, status: 'pending' as const, type_key: 'real_estate', paper_key: paper.key, verification: null, resolution_evidence: null, replaced_by: null, created_at: now, updated_at: now };
    assert.ok(buildDocumentsSection('tok', [row], YEAR).includes(paper.shortNameHe));

    // The first list of a new client: the item name and the description, as they are.
    const seed = catalogSeedRows(YEAR, profile.catalog).find((r) => r.typeKey === 'mortgage_balance')!;
    assert.deepEqual(seed, { typeKey: 'mortgage_balance', name: filled(mortgage.nameHe), description: filled(mortgage.descriptionHe) });

    // An item for a downloaded document: the item name (with the company) and the description.
    const study = profile.catalog.find((type) => type.key === 'study_fund')!;
    const open = { ...row, id: 'row-2', name: filled(study.nameHe), status: 'unresolved' as const, type_key: 'study_fund', paper_key: null };
    const plans = planFetchedRows(getProviderSpec('phoenix'), [{ buffer: Buffer.from('%PDF-'), filename: 'a.pdf', contentType: 'application/pdf', title: 'דוח שנתי 2025', kind: 'study_fund_annual' }], [open], YEAR);
    assert.equal(plans.length, 1);
    assert.ok(plans[0]!.name.startsWith(`${filled(study.nameHe)} — `));
    assert.equal(plans[0]!.description, filled(study.descriptionHe));
  });

  it('the list of other readers names the two planner sections and the two code steps', () => {
    assert.deepEqual(
      OTHER_CATALOG_READERS.map((other) => (other.reader.kind === 'stage' ? other.reader.via : 'code')),
      [TYPE_REQUIREMENTS_SECTION, DOCUMENTS_SECTION, 'code', 'code'],
    );
  });
});
