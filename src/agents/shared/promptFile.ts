import { readFileSync } from 'node:fs';

/**
 * Loads one prompt text that lives as a plain .md file next to the calling
 * module (`loadPrompt(new URL('./goal.md', import.meta.url))`).
 * Dev (tsx) resolves into src/; production resolves into dist/src, where the
 * build's copy step (scripts/copyPromptAssets.mjs) placed the .md files —
 * tsc itself does not copy non-TS assets.
 *
 * Read once at module load: a missing file should crash the process at boot,
 * not mid-conversation.
 */
export function loadPrompt(url: URL): string {
  return readFileSync(url, 'utf8').replace(/\r\n/g, '\n').trimEnd();
}

/**
 * Loads the source text of one function that builds the value of a stage
 * variable (openspec `admin-agent-type-page`, "Every function that builds a
 * variable value is its own file"): the `.ts` file of a `promptValues` folder,
 * as it is written, for the functions tab of the admin's agent type screen.
 * Dev (tsx) resolves into src/; production resolves into dist/src, where the
 * build's copy step (scripts/copyPromptAssets.mjs) placed the file next to its
 * compiled module. Read at module load by the registry
 * (shared/stageVariables.ts), so a missing file stops the boot.
 */
export function loadValueSource(url: URL): string {
  return readFileSync(url, 'utf8').replace(/\r\n/g, '\n').trimEnd();
}

/**
 * One section of the system instructions (openspec `admin-agent-type-page`,
 * "Every section of the system instructions is its own file"): the text of one
 * .md file. The id is the file name without `.md`; the admin's section links
 * (`#/agents/<agentType>/prompt/<id>`) use it, so it must stay stable.
 */
export interface PromptSection {
  id: string;
  text: string;
}

/**
 * Loads the sections of a prompt folder in the order of `ids`: `<id>.md` each.
 * `dir` is the folder of the calling module (`new URL('./', import.meta.url)`).
 * Read once at module load, so a missing file stops the boot.
 */
export function loadPromptSections(dir: URL, ids: readonly string[]): PromptSection[] {
  return ids.map((id) => ({ id, text: loadPrompt(new URL(`${id}.md`, dir)) }));
}

/** What stands between two sections of a template: one blank line. */
export const PROMPT_SECTION_SEPARATOR = '\n\n';

/** The template the planner sends: its sections in order, one blank line between two. */
export function joinPromptSections(sections: readonly PromptSection[]): string {
  return sections.map((section) => section.text).join(PROMPT_SECTION_SEPARATOR);
}

/** A first line that opens with a bold title: `**title**` or `**title:** text`. */
const TITLE_LINE = /^\*\*(.+?)\*\*/;

/**
 * The title of a section as the admin screen shows it: the bold title that
 * opens its first line, without the bold marks and the closing colon. Empty
 * for a section that opens with plain text (the opening of a template).
 */
export function promptSectionTitle(text: string): string {
  return (TITLE_LINE.exec(text)?.[1] ?? '').replace(/:$/, '').trim();
}

/** Where a title's extra starts: a note in brackets (" (") or a subtitle after a dash (" - "). */
const TITLE_EXTRA = / \(| - /;

/**
 * The short title of a section, as a row of the admin screen shows it
 * (openspec `admin-agent-type-page`, "The template block is shown as parts"):
 * its title cut before the first " (" or " - ", so the row names no tool list
 * and no subtitle. A hyphen with no space on both sides ("ב-WhatsApp") does
 * not cut. The file keeps its full title: only the row is shorter.
 */
export function promptSectionShortTitle(text: string): string {
  return promptSectionTitle(text).split(TITLE_EXTRA)[0]!.trim();
}

/**
 * Substitutes {{placeholder}} tokens. Unknown placeholders are left verbatim
 * so a typo is visible in the output instead of silently vanishing.
 */
export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (match, name: string) => (name in vars ? vars[name]! : match));
}
