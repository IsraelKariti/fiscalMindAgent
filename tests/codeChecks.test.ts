import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

// openspec `code-gates`, "Every code check of a model answer has an id and is
// listed once" and "Every code check is its own file": the list of checks, the
// check files and the code that runs the checks must say the same thing.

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

const { CHECK_FOLDERS, CODE_CHECKS, checkFilePath, checkFunctionName } = await import('../src/agents/shared/codeChecks.js');
const { LLM_CALL_PURPOSES } = await import('../src/llm/modelCatalog.js');
const { DECISION_TOOLS } = await import('../src/agents/declarationOfCapital/decisionTools.js');
const { ANNUAL_REPORT_TOOL_NAMES } = await import('../src/agents/annualReport/tools/names.js');
const { toolJsonSchemas } = await import('../src/agents/declarationOfCapital/decisionTools.js');
const { CAPITAL_TOOLS } = await import('../src/agents/declarationOfCapital/capitalTools.js');
const { ANNUAL_REPORT_TOOLS } = await import('../src/agents/annualReport/tools/index.js');
const { TIE_REFUSAL_ADVICE } = await import('../src/agents/declarationOfCapital/fileTies.js');

const posix = (path: string): string => path.split(sep).join('/');

/** Every .ts file under a folder, as repository paths with forward slashes. */
function tsFilesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return tsFilesUnder(path);
    return name.endsWith('.ts') ? [posix(relative('.', path))] : [];
  });
}

const isCheckFile = (path: string): boolean => CHECK_FOLDERS.some((folder) => path.startsWith(`${folder}/`));
const checkFiles = CHECK_FOLDERS.flatMap((folder) => tsFilesUnder(folder));
const otherSources = tsFilesUnder('src').filter((path) => !isCheckFile(path));
const read = (path: string): string => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');

/**
 * The files that run checks: each calls the check files and writes no failure
 * text of its own. A line that is a programming error and not a check carries
 * the comment `// not a check`.
 */
const RULE_FILES = [
  'src/agents/shared/injectionScanRules.ts',
  'src/agents/shared/messageJudgeRules.ts',
  'src/agents/shared/messageJudge.ts',
  'src/agents/declarationOfCapital/pageOrientationRules.ts',
  'src/agents/declarationOfCapital/splitFileRules.ts',
  'src/agents/declarationOfCapital/analyzeFileRules.ts',
  'src/agents/declarationOfCapital/formIntakeRules.ts',
  'src/agents/declarationOfCapital/verifyChecks.ts',
  'src/agents/declarationOfCapital/spouseIdentity.ts',
  'src/agents/declarationOfCapital/decisionSchema.ts',
  'src/agents/declarationOfCapital/catalog.ts',
  'src/agents/declarationOfCapital/decisionJudge.ts',
  'src/agents/declarationOfCapital/weeklyReminder.ts',
  'src/agents/declarationOfCapital/decisionTools.ts',
  'src/agents/declarationOfCapital/standaloneStep.ts',
  'src/agents/declarationOfCapital/fileTies.ts',
  'src/agents/declarationOfCapital/plan.ts',
  'src/agents/shared/promptSafety.ts',
  'src/agents/annualReport/tools/addRequiredDocument.ts',
  'src/agents/annualReport/tools/attachReceivedFile.ts',
  'src/agents/annualReport/tools/markReceivedOutsideWhatsapp.ts',
  'src/agents/annualReport/tools/markTypeNotRequired.ts',
  'src/agents/annualReport/tools/removeDocument.ts',
];

/** The shapes a failure text takes when it is written straight into the code that runs the checks. */
const BARE_TEXT: { name: string; pattern: RegExp }[] = [
  { name: 'throw new Error(<text>)', pattern: /throw new Error\(\s*[`'"]/g },
  { name: 'refused(<text>)', pattern: /\brefused\(\s*[`'"]/g },
  { name: 'refuse(<text>)', pattern: /\brefuse\(\s*[`'"]/g },
  { name: 'dropped.push(<text>)', pattern: /dropped\.push\(\s*[`'"]/g },
  { name: "check('key', passed, <text>)", pattern: /\bcheck\(\s*'[a-z_]+'\s*,(?:[^,()]|\([^()]*\))*,\s*[`'"]/g },
  // The file check writes its entries with entry() and add(); a passed entry carries the empty text ''.
  { name: "entry('key', passed, <text>)", pattern: /\b(?:entry|add)\(\s*'[a-z_]+'\s*,(?:[^,()]|\([^()]*\))*,\s*(?:`|'(?!')|"(?!"))/g },
];

/** The places of one source text that write a failure text themselves, as "line: shape". */
function bareTexts(source: string): string[] {
  const lines = source.split('\n');
  const found: string[] = [];
  for (const { name, pattern } of BARE_TEXT) {
    for (const match of source.matchAll(pattern)) {
      const line = source.slice(0, match.index).split('\n').length;
      if (lines[line - 1]!.includes('// not a check')) continue;
      found.push(`${line}: ${name}`);
    }
  }
  return found;
}

describe('the list of code checks', () => {
  it('every id is unique, lower case with underscores, and is not the key of a stage', () => {
    const ids = CODE_CHECKS.map((c) => c.id);
    const twice = ids.filter((id, i) => ids.indexOf(id) !== i);
    assert.deepEqual(twice, [], 'ids listed twice');
    for (const id of ids) {
      assert.match(id, /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/, id);
      assert.ok(!(LLM_CALL_PURPOSES as readonly string[]).includes(id), `${id} is the key of a stage`);
    }
  });

  it('every entry has a Hebrew name and a Hebrew line', () => {
    for (const c of CODE_CHECKS) {
      assert.match(c.nameHe, /[\u0590-\u05FF]/, `${c.id}: nameHe`);
      assert.match(c.checksHe, /[\u0590-\u05FF]/, `${c.id}: checksHe`);
    }
  });

  it('only a planner check names tools, and every tool it names is offered by an agent type the check applies to', () => {
    const capital = new Set<string>(DECISION_TOOLS.map((t) => t.name));
    const annual = new Set<string>(Object.values(ANNUAL_REPORT_TOOL_NAMES));
    for (const c of CODE_CHECKS) {
      if (c.stage !== 'planner') {
        assert.equal(c.tools, undefined, `${c.id}: tools on a check that is not of the planner`);
        continue;
      }
      // The formless capital declaration agent offers the capital declaration's tools (openspec `capital-declaration-formless`).
      const types = c.home === 'annual' ? ['annual_report_assistant'] : (c.agentTypes ?? ['declaration_of_capital', 'annual_report_assistant', 'capital_declaration_formless']);
      for (const tool of c.tools ?? []) {
        const offersCapitalTools = types.includes('declaration_of_capital') || types.includes('capital_declaration_formless');
        const offered = (offersCapitalTools && capital.has(tool)) || (types.includes('annual_report_assistant') && annual.has(tool));
        assert.ok(offered, `${c.id}: no agent type it applies to offers the tool ${tool}`);
      }
    }
  });

  it('the path of a check is built from its home, its stage and its id in camelCase', () => {
    assert.equal(checkFunctionName('set_company_in_quote'), 'setCompanyInQuote');
    assert.equal(
      checkFilePath({ id: 'set_company_in_quote', stage: 'planner', home: 'engine' }),
      'src/agents/declarationOfCapital/checks/planner/setCompanyInQuote.ts',
    );
    assert.equal(checkFilePath({ id: 'hit_has_evidence', stage: 'injection_detection_llm', home: 'shared' }), 'src/agents/shared/checks/injection_detection_llm/hitHasEvidence.ts');
  });
});

describe('the check files', () => {
  it('every check file is the file of exactly one entry, and every entry has its file', () => {
    const listed = CODE_CHECKS.map((c) => c.file);
    assert.deepEqual(
      checkFiles.filter((file) => !listed.includes(file)),
      [],
      'check files that no entry names',
    );
    assert.deepEqual(
      listed.filter((file) => !checkFiles.includes(file)),
      [],
      'entries whose file is missing',
    );
    for (const c of CODE_CHECKS) assert.equal(c.code, read(c.file).trimEnd(), `${c.id}: the code of the entry is the text of its file`);
  });

  it('a check file exports one function, named as the file', async () => {
    for (const c of CODE_CHECKS) {
      const module = (await import(pathToFileURL(c.file).href)) as Record<string, unknown>;
      assert.deepEqual(Object.keys(module), [c.fn], `${c.file} exports`);
      assert.equal(typeof module[c.fn], 'function', `${c.file}: ${c.fn} is a function`);
    }
  });

  it('a check file imports no database, model, audit or sending module', () => {
    for (const c of CODE_CHECKS) {
      const impure = c.code
        .split('\n')
        .filter((line) => /^import (?!type )/.test(line) && /['"][^'"]*\/(db|llm|audit|queue|storage|twilio|resend|monday|events)\//.test(line));
      assert.deepEqual(impure, [], `${c.file} imports`);
    }
  });

  it('the function of every check file is called by the code that runs the checks', () => {
    const sources = otherSources.map(read);
    for (const c of CODE_CHECKS) {
      const tail = `/checks/${c.stage}/${c.fn}.js'`;
      const usedOutside = sources.some((source) => source.includes(tail));
      // A check file may also be called by another check file (a rule two stages share).
      const usedByCheck = CODE_CHECKS.some((other) => other.id !== c.id && other.code.includes(`/${c.fn}.js'`));
      assert.ok(usedOutside || usedByCheck, `${c.file}: no code imports it`);
    }
  });
});

/**
 * What the function of a check file returns, per return: the id it marks the failure with through
 * `failed('<id>', <text>)` and the text as it is written, or `bare` for a value that is returned as it is.
 * `null` (the check passed) is no return of a failure.
 */
function failuresOf(code: string, fn: string): { id: string | null; text: string }[] {
  const source = ts.createSourceFile('check.ts', code, ts.ScriptTarget.Latest, true);
  const found: { id: string | null; text: string }[] = [];
  const read = (expression: ts.Expression): void => {
    let e = expression;
    while (ts.isParenthesizedExpression(e)) e = e.expression;
    if (e.kind === ts.SyntaxKind.NullKeyword) return;
    if (ts.isConditionalExpression(e)) {
      read(e.whenTrue);
      read(e.whenFalse);
      return;
    }
    if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken && e.right.kind === ts.SyntaxKind.NullKeyword) return read(e.left);
    const id = ts.isCallExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === 'failed' && e.arguments.length === 2 ? e.arguments[0]! : null;
    if (id && ts.isStringLiteral(id) && ts.isCallExpression(e)) found.push({ id: id.text, text: e.arguments[1]!.getText(source) });
    else found.push({ id: null, text: e.getText(source) });
  };
  source.forEachChild((node) => {
    if (!ts.isFunctionDeclaration(node) || node.name?.text !== fn || !node.body) return;
    const visit = (inner: ts.Node): void => {
      // A function inside the check has returns of its own.
      if (inner !== node && ts.isFunctionLike(inner)) return;
      if (ts.isReturnStatement(inner) && inner.expression) read(inner.expression);
      inner.forEachChild(visit);
    };
    visit(node);
  });
  return found;
}

// openspec `code-gates`, "A failed code check of the planner stage is known by its id".
describe('a planner check marks its failure with its id', () => {
  const planner = CODE_CHECKS.filter((c) => c.stage === 'planner');

  it('every return of a failure goes through failed() with the id of the file\'s own entry', () => {
    const faults: string[] = [];
    for (const c of planner) {
      const failures = failuresOf(c.code, c.fn);
      // A check that never fails reports a value: it marks nothing.
      if (c.outcome === 'info_only') {
        if (failures.some((f) => f.id !== null)) faults.push(`${c.file}: a check that never fails marks a failure`);
        continue;
      }
      if (failures.length === 0) faults.push(`${c.file}: no return of a failure was found`);
      for (const f of failures) {
        if (f.id === null) faults.push(`${c.file}: returns ${f.text.slice(0, 60)} without failed('${c.id}', …)`);
        else if (f.id !== c.id) faults.push(`${c.file}: marks its failure as '${f.id}', its entry is '${c.id}'`);
      }
    }
    assert.deepEqual(faults, []);
  });

  it('the scan finds a check file that returns its text as it is, and one that names another check', () => {
    const bare = "export function someRule(n: number): string | null {\n  return n > 3 ? `too many (${n})` : null;\n}";
    assert.deepEqual(failuresOf(bare, 'someRule'), [{ id: null, text: '`too many (${n})`' }]);
    const other = "export function someRule(n: number): string | null {\n  if (n > 3) return failed('other_rule', 'too many');\n  return null;\n}";
    assert.deepEqual(failuresOf(other, 'someRule'), [{ id: 'other_rule', text: "'too many'" }]);
  });

  it('no two planner checks write the same text', () => {
    const writers = new Map<string, string[]>();
    for (const c of planner) {
      for (const f of failuresOf(c.code, c.fn)) {
        // Only a text written in the file can be compared; a value built elsewhere is not.
        if (f.id === null || !/^[`'"]/.test(f.text)) continue;
        writers.set(f.text, [...new Set([...(writers.get(f.text) ?? []), c.id])]);
      }
    }
    const shared = [...writers].filter(([, ids]) => ids.length > 1).map(([text, ids]) => `${ids.join(' + ')}: ${text.slice(0, 80)}`);
    assert.deepEqual(shared, []);
  });
});

/** A word with an underscore: the shape of a tool name, a parameter name, a fixed value, and of a field of the retired answer form. */
const NAME_WORD = /[a-z][a-z0-9]*(?:_[a-z0-9]+)+/g;

/** The text of a failure as it is written in the file, without the `${…}` parts the code fills in. */
function writtenText(source: string): string {
  let out = '';
  let depth = 0;
  for (let i = 0; i < source.length; i += 1) {
    if (depth === 0 && source[i] === '$' && source[i + 1] === '{') {
      depth = 1;
      i += 1;
      out += ' ';
    } else if (depth > 0) {
      if (source[i] === '{') depth += 1;
      else if (source[i] === '}') depth -= 1;
    } else out += source[i];
  }
  return out;
}

/** The names a failure text writes that the model was never given. */
function unknownNames(source: string, known: ReadonlySet<string>): string[] {
  return [...new Set(writtenText(source).match(NAME_WORD) ?? [])].filter((word) => !known.has(word));
}

// openspec `code-gates`, "A refusal text of the planner stage uses only names the model was given".
describe('a refusal text of the planner stage names only what the model was given', () => {
  // Every word with an underscore in the tool definitions of the three tool lists: tool names, parameter names, fixed values, descriptions.
  const known = new Set<string>();
  const collect = (value: unknown): void => {
    if (typeof value === 'string') for (const word of value.match(NAME_WORD) ?? []) known.add(word);
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === 'object') {
      for (const [key, inner] of Object.entries(value)) {
        collect(key);
        collect(inner);
      }
    }
  };
  for (const tools of [DECISION_TOOLS, CAPITAL_TOOLS, ANNUAL_REPORT_TOOLS]) collect(toolJsonSchemas(tools));
  // The code of a refused file attach is not a sentence: the model receives it with the sentence of the code (fileTies.ts).
  const tieCodes = new Set(Object.keys(TIE_REFUSAL_ADVICE));

  it('no planner check file writes a name of the retired answer form, or any other name the tools do not hold', () => {
    const faults: string[] = [];
    for (const c of CODE_CHECKS.filter((check) => check.stage === 'planner')) {
      for (const f of failuresOf(c.code, c.fn)) {
        if (f.id === null || tieCodes.has(f.text.slice(1, -1))) continue;
        for (const word of unknownNames(f.text, known)) faults.push(`${c.file}: "${word}" is not a name of the tool definitions`);
      }
    }
    assert.deepEqual(faults, []);
  });

  it('the scan finds a name of the retired answer form, and reads no name out of a filled-in part', () => {
    assert.deepEqual(unknownNames('`added_instances: document ${entry.anchor_document_id} goes through resolved_documents`', known), ['added_instances', 'resolved_documents']);
    assert.deepEqual(unknownNames("'follow_up chose free-form whatsapp'", known), ['follow_up']);
    assert.deepEqual(unknownNames('`${what}: evidence_message_id "${evidence.message_id}" is not a stored message, see ${rows.map((r) => `${r.some_key}`).join()}`', known), []);
    assert.ok(known.has('anchor_document_id') && known.has('add_required_document_to_client_list') && known.has('not_required'));
  });

  it('every code of a refused file attach has its sentence', () => {
    const codes = CODE_CHECKS.filter((check) => check.stage === 'planner')
      .flatMap((c) => failuresOf(c.code, c.fn))
      .filter((f) => /^'[a-z_]+'$/.test(f.text))
      .map((f) => f.text.slice(1, -1));
    assert.deepEqual([...new Set(codes)].sort(), [...tieCodes].sort());
    for (const sentence of Object.values(TIE_REFUSAL_ADVICE)) assert.ok(sentence.length > 20);
  });
});

describe('the code that runs the checks', () => {
  it('writes no failure text of its own', () => {
    for (const file of RULE_FILES) assert.deepEqual(bareTexts(read(file)), [], `${file} writes a failure text itself`);
  });

  it('the scan finds a text that is written straight into the code', () => {
    const sample = [
      "if (!row) throw new Error(`${what}: no such row`);",
      "if (state.asked) return refused('one question per run');",
      "return refuse(`${tool}: nothing to mark`);",
      "dropped.push(`${typeKey}: required without instances`);",
      "checks.push(check('legible', analysis.legible !== false, 'illegible', { observed }));",
      "throw new Error(`standaloneStep: no check`); // not a check",
      'if (fault) throw new Error(fault);',
      "checks.push(check('legible', note === null, note, { observed: quoteOf(a, b) }));",
      "return entry('legible', answer.legible, 'not legible', answer.legible ? 'yes' : 'no');",
      "add('subject', true, '', renderParties(ownerInputs), acceptedFor);",
      "add('subject', fault === null, fault ?? '', observed, expected);",
    ].join('\n');
    assert.deepEqual(bareTexts(sample).sort(), [
      '1: throw new Error(<text>)',
      '2: refused(<text>)',
      '3: refuse(<text>)',
      '4: dropped.push(<text>)',
      "5: check('key', passed, <text>)",
      "9: entry('key', passed, <text>)",
    ]);
  });
});
