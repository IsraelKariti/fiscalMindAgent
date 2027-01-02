import { createHmac } from 'node:crypto';
import { injectionRegexLabels } from './injectionRegex.js';
import { noSectionCodeInText } from './checks/planner/noSectionCodeInText.js';
import { renderTemplate } from './promptFile.js';
import { SHARED_PROMPT_TEXT } from './prompt/index.js';

/**
 * Content-level prompt-injection defenses shared by every agent that feeds
 * untrusted text (email bodies, WhatsApp messages, file-analysis output, sheet
 * cells, monday docs) into an LLM prompt.
 *
 * Three layers live here:
 *  1. sanitizeUntrusted / sanitizeInline — strip characters and fence-lookalike
 *     lines that let content break out of its data section.
 *  2. Nonce fences — section delimiters carry a per-call random token, so
 *     injected text can't forge a section boundary it can't name.
 *  3. detectInjectionHeuristics — the regex tripwires of injectionRegex.ts,
 *     used for transcript annotation here and as the first hard gate in the
 *     screening chain (injectionScreen.ts).
 */

/** Bidi overrides, zero-width chars, and BOM — invisible characters used to disguise instruction text. */
const INVISIBLE_CHARS = new RegExp('[\\u200B-\\u200F\\u202A-\\u202E\\u2066-\\u2069\\uFEFF]', 'g');

/** C0 control chars except \n and \t, plus DEL. */
const CONTROL_CHARS = new RegExp('[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]', 'g');

/** A run of fence characters (---, ===, ```, ~~~, ___) that could mimic a section delimiter. */
const FENCE_RUN = /[-=~`_]{3,}/g;

/**
 * Cleans one untrusted multi-line string for inclusion inside a fenced data
 * section: strips invisible/control characters, defangs fence-lookalike lines,
 * and caps the length (truncation is marked so the LLM knows content is missing).
 */
export function sanitizeUntrusted(text: string, maxLen = 20_000): string {
  let out = text
    .replace(INVISIBLE_CHARS, '')
    .replace(CONTROL_CHARS, '')
    .replace(FENCE_RUN, (run) => '·'.repeat(run.length));
  if (out.length > maxLen) out = `${out.slice(0, maxLen)}\n[...truncated]`;
  return out;
}

/**
 * Cleans one untrusted string that must stay on a single line (filenames,
 * sheet cells, file-analysis fields): sanitizeUntrusted plus newline collapse.
 */
export function sanitizeInline(text: string, maxLen = 300): string {
  let out = text
    .replace(INVISIBLE_CHARS, '')
    .replace(CONTROL_CHARS, '')
    .replace(/\s*\n\s*/g, ' ')
    .replace(FENCE_RUN, (run) => '·'.repeat(run.length))
    .trim();
  if (out.length > maxLen) out = `${out.slice(0, maxLen)} [...truncated]`;
  return out;
}

// Per-prompt random fence token; content can't forge a boundary it can't predict. Its own file: promptValues/makeFenceToken.ts.
export { makeFenceToken } from './promptValues/makeFenceToken.js';

/**
 * The planner's fence token of one client (openspec `planner-prompt-caching`):
 * the same on every run, so the start of the planner's input repeats byte for
 * byte and the provider's prompt cache can serve it; different for every
 * client; and derived with a server secret, so nothing a client knows gives
 * it away. Never stored. The planner's gate refuses an outgoing text that
 * contains it (`fenceTokenFault`), which closes the one way a client could
 * learn it. Other stages keep `makeFenceToken`.
 */
export function plannerFenceToken(clientId: string, secret: string): string {
  return createHmac('sha256', secret).update(`planner-fence:${clientId}`).digest('hex').slice(0, 8);
}

/** Why an outgoing text may not be sent: it repeats the fence token; null when it does not. */
export function fenceTokenFault(text: string, token: string | undefined, what: string): string | null {
  return noSectionCodeInText(text, token, what);
}

/** Opens a data section, e.g. `--- MESSAGE THREAD [a1b2c3d4] ---`. Section names stay stable so prompt text can reference them. */
export function fence(token: string, name: string): string {
  return `--- ${name} [${token}] ---`;
}

/** Closes a data section opened with fence(). */
export function endFence(token: string, name: string): string {
  return `--- END ${name} [${token}] ---`;
}

/**
 * The untrusted-data doctrine appended to every agent's system instruction —
 * outside any accountant-editable template, so a custom template can never
 * drop it. The model is NOT asked for an injection verdict: detection is the
 * dedicated screens' job (injectionScreen.ts), before the prompt is built.
 * `platformSections` names the fenced sections the platform itself writes
 * (channel state, fetch guidance): their guidance is binding, unlike the
 * client-sourced content around them. `ownText` is the text of a type that
 * words the rule itself (collectorProfileTypes.ts `ownBlocks.input_safety`);
 * absent = the shared text.
 */
export function buildUntrustedDataDoctrine(platformSections: readonly string[], ownText?: string): string {
  // The fixed text is prompt/input_safety.md; its last line names the platform sections and is dropped when there are none.
  const lines = (ownText ?? SHARED_PROMPT_TEXT.input_safety).split('\n');
  const kept = platformSections.length > 0 ? lines : lines.filter((line) => !line.includes('{{platform_sections}}'));
  return renderTemplate(kept.join('\n'), { platform_sections: platformSections.join(', ') });
}

/**
 * Injection tripwires (step injection_detection_regex, shared/injectionRegex.ts):
 * returns the labels of every pattern the text sets off (empty = clean). Kept
 * here for the transcript builders that annotate inbound content.
 */
export function detectInjectionHeuristics(text: string): string[] {
  return injectionRegexLabels(text);
}
