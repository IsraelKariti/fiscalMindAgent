import type { CodeCheckEntry, CodeCheckHome } from './codeCheckTypes.js';
import { INJECTION_SCAN_CHECKS } from './codeCheckEntries/injectionDetectionLlm.js';
import { FORM_MAPPING_CHECKS } from './codeCheckEntries/questionnaireSchemaMapping.js';
import { PLANNER_CHECKS } from './codeCheckEntries/planner.js';
import { MESSAGE_JUDGE_CHECKS } from './codeCheckEntries/messageJudge.js';
import { PAGE_ORIENTATION_CHECKS } from './codeCheckEntries/pageOrientation.js';
import { FILE_SPLITTING_CHECKS } from './codeCheckEntries/fileSplitting.js';
import { FILE_CLASSIFICATION_CHECKS } from './codeCheckEntries/fileClassification.js';
import { FILE_CHECK_CHECKS } from './codeCheckEntries/fileContentExtraction.js';
import { loadValueSource } from './promptFile.js';

/**
 * The code checks of model answers (openspec `code-gates`, "Every code check of
 * a model answer has an id and is listed once" and "Every code check is its own
 * file"): every rule that code applies to an answer of a model, on both agent
 * types. One entry per check; the code of a check is one function in its own
 * file, named as the id of the check in camelCase. The code checks tab of the
 * admin's agent type screen reads this list (agentTypeChecks.ts), and the code
 * that runs the checks calls the same files, so the two cannot differ.
 *
 * A check of a text that came from the client and not from a model
 * (`injection_detection_regex`) is not in the list.
 */

export { TRACE_KEY_DOCUMENT_TYPE, TRACE_KEY_JUDGMENT } from './codeCheckTypes.js';
export type { CheckAgentType, CodeCheckEntry, CodeCheckHome, CodeCheckOutcome } from './codeCheckTypes.js';

/** One check with its file. */
export interface CodeCheck extends CodeCheckEntry {
  /** The name of the function, which is the name of the file: the id in camelCase. */
  fn: string;
  /** The path of the file in the repository. */
  file: string;
  /** The text of the file, as it is written. */
  code: string;
}

const HOMES: Record<CodeCheckHome, { dir: string; url: URL }> = {
  engine: { dir: 'src/agents/declarationOfCapital/checks', url: new URL('../declarationOfCapital/checks/', import.meta.url) },
  annual: { dir: 'src/agents/annualReport/checks', url: new URL('../annualReport/checks/', import.meta.url) },
  shared: { dir: 'src/agents/shared/checks', url: new URL('./checks/', import.meta.url) },
};

/** The folders that hold check files, as repository paths. */
export const CHECK_FOLDERS: readonly string[] = Object.values(HOMES).map((home) => home.dir);

/** The name of the function and of the file of a check: its id in camelCase (`set_company_in_quote` → `setCompanyInQuote`). */
export function checkFunctionName(id: string): string {
  return id.replace(/_([a-z0-9])/g, (_, char: string) => char.toUpperCase());
}

/** The path of the file of a check in the repository: `<home>/<stageKey>/<id in camelCase>.ts`. */
export function checkFilePath(entry: Pick<CodeCheckEntry, 'id' | 'stage' | 'home'>): string {
  return `${HOMES[entry.home].dir}/${entry.stage}/${checkFunctionName(entry.id)}.ts`;
}

/** The entries in the order of the stages tab; inside a stage, in the order the code runs the checks. */
export const CODE_CHECK_ENTRIES: readonly CodeCheckEntry[] = [
  ...INJECTION_SCAN_CHECKS,
  ...FORM_MAPPING_CHECKS,
  ...PLANNER_CHECKS,
  ...MESSAGE_JUDGE_CHECKS,
  ...PAGE_ORIENTATION_CHECKS,
  ...FILE_SPLITTING_CHECKS,
  ...FILE_CLASSIFICATION_CHECKS,
  ...FILE_CHECK_CHECKS,
];

/**
 * Every check with the text of its file. Read at module load, so a check whose
 * file is missing stops the boot (dev resolves into src/; production into
 * dist/src, where scripts/copyPromptAssets.mjs placed the check files).
 */
export const CODE_CHECKS: readonly CodeCheck[] = CODE_CHECK_ENTRIES.map((entry) => {
  const fn = checkFunctionName(entry.id);
  return { ...entry, fn, file: checkFilePath(entry), code: loadValueSource(new URL(`${entry.stage}/${fn}.ts`, HOMES[entry.home].url)) };
});
