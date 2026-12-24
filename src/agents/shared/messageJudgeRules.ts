/**
 * Step validate_message_judge — the code check of the answer of the message
 * judge (openspec `message-judge`, "The answer of the judge passes a code gate
 * before it is used"). Pure: no llm/db/audit imports, so the tests and the
 * evals harness run without an API key.
 *
 * Decision table, per judgment:
 *   passed                                   → passed
 *   not_applicable                           → not_applicable (refuses nothing)
 *   failed + reason + a quote that is found  → failed (kept)
 *   failed without a reason or a quote       → not_decided
 *   failed + a quote that is not found       → not_decided
 *   failed + a reason over 300 characters    → not_decided
 *   failed + a text with the section code    → not_decided
 * A check here never turns a failed judgment into a passed one, and never the
 * other way round: the only move is failed → not_decided.
 *
 * The whole answer is unusable (result false) only when it does not hold
 * exactly one valid result for every judgment of the list.
 *
 * Checks reported: `judgments_complete`, then one entry per judgment under the
 * key of the judgment — passed (true), failed and kept (false, the reason of
 * the judge as the note, its quote as the observed value), or not decided
 * (null: `not_applicable`, or the reason the gate did not keep the failure).
 */

import { z } from 'zod';
import { judgmentEvidenceGiven } from './checks/message_judge/judgmentEvidenceGiven.js';
import { judgmentEvidenceVerbatim } from './checks/message_judge/judgmentEvidenceVerbatim.js';
import { judgmentReasonLength } from './checks/message_judge/judgmentReasonLength.js';
import { judgmentReasonNoSectionCode } from './checks/message_judge/judgmentReasonNoSectionCode.js';
import { judgmentsComplete } from './checks/message_judge/judgmentsComplete.js';
import { check, type GateCheck } from './gateChecks.js';
import { JUDGMENT_RESULTS, MESSAGE_JUDGMENT_KEYS, type MessageJudgmentKey } from './messageJudgments.js';

/**
 * The answer the judge is asked for. `reason` and `evidence` are plain
 * strings, "" when there is nothing to say: Anthropic strict schemas reject
 * `null` in a type list (see InjectionScreenSchema).
 */
export const MessageJudgeSchema = z.object({
  judgments: z.array(
    z.object({
      key: z.enum(MESSAGE_JUDGMENT_KEYS),
      result: z.enum(JUDGMENT_RESULTS),
      /** One short sentence in English: why. */
      reason: z.string(),
      /** For `failed`: one continuous quote, word for word, from the message or from the input. "" otherwise. */
      evidence: z.string(),
    }),
  ),
});

/** The answer as code reads it: the keys and the results are checked by the gate, not by the parser, so a bad one is reported and not thrown. */
export const MessageJudgeAnswerSchema = z.object({
  judgments: z.array(z.object({ key: z.string(), result: z.string(), reason: z.string().default(''), evidence: z.string().default('') })),
});
export type MessageJudgeRaw = z.infer<typeof MessageJudgeAnswerSchema>;

/** What the gate made of one judgment. */
export type JudgmentVerdict = 'passed' | 'failed' | 'not_applicable' | 'not_decided';

export interface JudgedJudgment {
  key: MessageJudgmentKey;
  verdict: JudgmentVerdict;
  /** The reason of the judge, capped; null when it gave none. */
  reason: string | null;
  /** The quote of the judge, capped; null when it gave none. */
  evidence: string | null;
  /** Why the gate did not keep a failure; null for every other verdict. */
  notDecidedBecause: string | null;
}

export interface MessageJudgeContext {
  /** The message as the client will read it. */
  message: string;
  /** Everything else the judge read: the input of the planner run and the calls of the run with their results. */
  input: string;
  /** The section codes a reason or a quote may not carry: the code of the judge's own input, and the code of the planner input inside it. */
  tokens?: readonly string[];
}

export interface MessageJudgeGateResult {
  /** true = the answer as a whole is usable (also when a judgment failed). */
  result: boolean;
  /** Why the answer is unusable; null when it is usable. */
  reason: string | null;
  /** One entry per judgment, in the order of the list; empty when the answer is unusable. */
  judgments: JudgedJudgment[];
  /** The judgments the gate kept as failed. */
  failed: JudgedJudgment[];
  checks: GateCheck[];
}

const cap = (text: string, max: number): string | null => (text.trim() === '' ? null : text.trim().slice(0, max));

/** A check entry of a judgment that did not decide (`passed: null`), with why as its note. */
function undecided(key: string, note: string | null, observed: string | null): GateCheck {
  return { key, passed: null, note, observed, expected: null };
}

const firstFault = (faults: readonly (string | null)[]): string | null => faults.find((fault) => fault !== null) ?? null;

/** Why a failed judgment is not kept, or null when it is: the first of the four checks that fails. */
function whyNotKept(reason: string, evidence: string, context: MessageJudgeContext): string | null {
  return (
    judgmentEvidenceGiven(reason, evidence) ??
    judgmentReasonLength(reason) ??
    firstFault((context.tokens ?? []).map((token) => judgmentReasonNoSectionCode(reason, evidence, token))) ??
    judgmentEvidenceVerbatim(evidence, [context.message, context.input])
  );
}

export function validateMessageJudge(raw: MessageJudgeRaw, context: MessageJudgeContext): MessageJudgeGateResult {
  const incomplete = judgmentsComplete(MESSAGE_JUDGMENT_KEYS, JUDGMENT_RESULTS, raw.judgments);
  const observedKeys = raw.judgments.map((j) => `${j.key}=${j.result}`).join(', ');
  const checks: GateCheck[] = [check('judgments_complete', incomplete === null, incomplete, { observed: observedKeys, expected: MESSAGE_JUDGMENT_KEYS.join(', ') })];
  if (incomplete !== null) return { result: false, reason: incomplete, judgments: [], failed: [], checks };

  const judgments: JudgedJudgment[] = MESSAGE_JUDGMENT_KEYS.map((key) => {
    const answer = raw.judgments.find((j) => j.key === key)!;
    const reason = cap(answer.reason, 300);
    const evidence = cap(answer.evidence, 500);
    if (answer.result === 'passed') return { key, verdict: 'passed', reason, evidence: null, notDecidedBecause: null };
    if (answer.result === 'not_applicable') return { key, verdict: 'not_applicable', reason, evidence: null, notDecidedBecause: null };
    const notKept = whyNotKept(answer.reason, answer.evidence, context);
    return notKept === null
      ? { key, verdict: 'failed', reason, evidence, notDecidedBecause: null }
      : { key, verdict: 'not_decided', reason, evidence, notDecidedBecause: notKept };
  });

  for (const j of judgments) {
    if (j.verdict === 'passed') checks.push(check(j.key, true, null, { observed: j.reason }));
    else if (j.verdict === 'failed') checks.push(check(j.key, false, j.reason, { observed: j.evidence }));
    else if (j.verdict === 'not_applicable') checks.push(undecided(j.key, j.reason, null));
    else checks.push(undecided(j.key, j.notDecidedBecause, j.evidence ?? j.reason));
  }
  return { result: true, reason: null, judgments, failed: judgments.filter((j) => j.verdict === 'failed'), checks };
}
