import { z } from 'zod';
import { check, type GateCheck } from '../shared/gateChecks.js';
import { CAPITAL_DOCUMENT_PAPER_VALUES } from './catalog.js';
import { formEmptyQuestionWasEmpty } from './checks/questionnaire_schema_mapping/formEmptyQuestionWasEmpty.js';
import { formInstanceNameLength } from './checks/questionnaire_schema_mapping/formInstanceNameLength.js';
import { formInstancePaper } from './checks/questionnaire_schema_mapping/formInstancePaper.js';
import { formInstancesWithinCap } from './checks/questionnaire_schema_mapping/formInstancesWithinCap.js';
import { formNotRequiredHasEvidence } from './checks/questionnaire_schema_mapping/formNotRequiredHasEvidence.js';
import { formNotRequiredHasQuestion } from './checks/questionnaire_schema_mapping/formNotRequiredHasQuestion.js';
import { formQuoteInAnswers } from './checks/questionnaire_schema_mapping/formQuoteInAnswers.js';
import { formRequiredHasInstances } from './checks/questionnaire_schema_mapping/formRequiredHasInstances.js';
import { formSingleInstanceType } from './checks/questionnaire_schema_mapping/formSingleInstanceType.js';
import { formTypeIsOpenRow } from './checks/questionnaire_schema_mapping/formTypeIsOpenRow.js';

/**
 * The pure contract of the form pre-resolution (formIntake.ts): the model's
 * output schema and the code-side validation of its proposals. Kept free of
 * db/LLM imports so tests can exercise the rules directly.
 */

/** One question/answer pair of the submitted form (monday column title + cell text; '' = left empty). */
export interface FormAnswer {
  question: string;
  answer: string;
}

// Injection detection is NOT this schema's job: the answers are screened by
// a dedicated pre-call (shared/injectionScreen.ts) before the mapping runs.

/**
 * The response schema, built PER CALL, in three flat parts kept deliberately
 * light for Anthropic's structured-output grammar compiler (a full per-key
 * entry object, inlined 17 times, was rejected as "compiled grammar too
 * large"; nullable/optional fields hit the 24-optional cap before that — so:
 * everything required, empty string / empty array means "absent"):
 *
 *  - `verdicts` — one REQUIRED enum property per type key still unresolved
 *    for this client. The model cannot skip a type (answering every key is
 *    the schema, 'unclear' is the explicit way out) and cannot name a row
 *    that doesn't exist.
 *  - `evidence` — one row per not_required verdict: the form question it
 *    rests on and the verbatim quote ('' when the question was left empty).
 *  - `instances` — one row per concrete document of a required verdict, with
 *    the paper it stands for when the type declares papers ('' = none;
 *    openspec `document-papers`).
 */
export function buildFormIntakeSchema(typeKeys: readonly [string, ...string[]]) {
  return z.object({
    verdicts: z.object(
      Object.fromEntries(typeKeys.map((k) => [k, z.enum(['required', 'not_required', 'unclear'])])),
    ),
    evidence: z.array(z.object({ type_key: z.enum(typeKeys), question: z.string(), quote: z.string() })),
    instances: z.array(
      z.object({ type_key: z.enum(typeKeys), name: z.string(), description: z.string(), paper_key: z.enum(FORM_PAPER_VALUES) }),
    ),
  });
}

/** The closed paper list the form mapping may name per instance; '' = the type has no papers. */
const FORM_PAPER_VALUES = ['', ...CAPITAL_DOCUMENT_PAPER_VALUES] as [string, ...string[]];

export type FormIntakeVerdict = 'required' | 'not_required' | 'unclear';

export interface FormIntakeResponse {
  verdicts: Record<string, FormIntakeVerdict>;
  evidence: { type_key: string; question: string; quote: string }[];
  instances: { type_key: string; name: string; description: string; paper_key: string }[];
}

/** Hard cap on concrete instances one resolution may create — same bound as the interview validator. */
export const MAX_FORM_INSTANCES = 10;

/** Whitespace-insensitive containment (the same rule the interview evidence uses). */
export function quoteAppearsIn(quote: string, text: string): boolean {
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
  const q = norm(quote);
  return q.length > 0 && norm(text).includes(q);
}

/** One seeded checklist row a form resolution may settle. */
export interface FormResolvableRow {
  id: string;
  typeKey: string;
  multiInstance: boolean;
}

export type ValidatedFormResolution =
  | {
      documentId: string;
      typeKey: string;
      resolution: 'not_required';
      evidence:
        | { source: 'form'; question: string; quote: string }
        | { source: 'form_empty'; question: string };
    }
  | {
      documentId: string;
      typeKey: string;
      resolution: 'required';
      instances: { name: string; description: string | null; paperKey: string | null }[];
    };

/**
 * Validates the model's per-type verdicts against the seeded rows and the
 * actual form answers. Invalid entries are dropped (with the reason collected)
 * rather than failing the whole pass — a dropped row simply stays unresolved
 * and the WhatsApp interview covers it, exactly like an explicit 'unclear'
 * (returned separately for logging). Duplicates are impossible now (object
 * keys are unique); an unknown key can only appear if the provider ignored
 * the schema, and is still dropped.
 */
export function validateFormResolutions(
  raw: FormIntakeResponse,
  rows: FormResolvableRow[],
  answers: FormAnswer[],
): { valid: ValidatedFormResolution[]; dropped: string[]; unclear: string[]; checks: GateCheck[] } {
  const byTypeKey = new Map(rows.map((r) => [r.typeKey, r]));
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
  const allAnswersText = answers
    .filter((a) => a.answer !== '')
    .map((a) => a.answer)
    .join('\n');
  // Questions the client left blank — "I don't have this" — the only ones a
  // quote-less not_required may rest on.
  const emptyQuestions = new Set(answers.filter((a) => a.answer === '').map((a) => norm(a.question)));
  const valid: ValidatedFormResolution[] = [];
  const dropped: string[] = [];
  const unclear: string[] = [];

  for (const [typeKey, verdict] of Object.entries(raw.verdicts)) {
    const row = byTypeKey.get(typeKey);
    const notOpen = formTypeIsOpenRow(typeKey, row);
    if (!row || notOpen) {
      dropped.push(notOpen!);
      continue;
    }
    if (verdict === 'unclear') {
      unclear.push(typeKey);
      continue;
    }

    if (verdict === 'not_required') {
      const proof = raw.evidence.find((e) => e.type_key === typeKey);
      const noProof = formNotRequiredHasEvidence(typeKey, proof);
      if (!proof || noProof) {
        dropped.push(noProof!);
        continue;
      }
      const question = proof.question.trim();
      const noQuestion = formNotRequiredHasQuestion(typeKey, question);
      if (noQuestion) {
        dropped.push(noQuestion);
        continue;
      }
      const quote = proof.quote.trim();
      if (quote === '') {
        // Quote-less resolution: valid only when the named question really was
        // left empty on the form (empty cell = the client doesn't have this).
        const notEmpty = formEmptyQuestionWasEmpty(typeKey, emptyQuestions.has(norm(question)));
        if (notEmpty) {
          dropped.push(notEmpty);
          continue;
        }
        valid.push({
          documentId: row.id,
          typeKey: row.typeKey,
          resolution: 'not_required',
          evidence: { source: 'form_empty', question: question.slice(0, 300) },
        });
        continue;
      }
      const notQuoted = formQuoteInAnswers(typeKey, quote, allAnswersText);
      if (notQuoted) {
        dropped.push(notQuoted);
        continue;
      }
      valid.push({
        documentId: row.id,
        typeKey: row.typeKey,
        resolution: 'not_required',
        evidence: { source: 'form', question: question.slice(0, 300), quote: quote.slice(0, 500) },
      });
      continue;
    }

    const instances = raw.instances
      .filter((i) => i.type_key === typeKey)
      .map((i) => ({
        name: i.name.trim(),
        description: i.description.trim() || null,
        paperKey: i.paper_key.trim() || null,
      }));
    // The checks of a "required" verdict, in order; the first that fails drops the verdict.
    // A type with papers: every instance stands for one of its papers (openspec `document-papers`).
    const instanceFault =
      formRequiredHasInstances(typeKey, instances) ??
      formInstanceNameLength(typeKey, instances) ??
      formInstancePaper(typeKey, instances) ??
      formSingleInstanceType(typeKey, instances, row) ??
      formInstancesWithinCap(typeKey, instances);
    if (instanceFault) {
      dropped.push(instanceFault);
      continue;
    }
    valid.push({ documentId: row.id, typeKey: row.typeKey, resolution: 'required', instances });
  }
  // One check per proposed verdict, in proposal order: dropped = failed with
  // the drop reason; accepted or left for the interview (unclear) = passed.
  const checks = Object.entries(raw.verdicts).map(([typeKey, verdict]) => {
    const prefix = `${typeKey}: `;
    const drop = dropped.find((d) => d.startsWith(prefix));
    // What the gate looked at: the verdict and, for a not_required, the
    // question and quote the model cited for it.
    const proof = verdict === 'not_required' ? raw.evidence.find((e) => e.type_key === typeKey) : undefined;
    const observed = proof
      ? `${verdict} — "${proof.question.trim()}": "${proof.quote.trim()}"`
      : verdict;
    return check(typeKey, drop === undefined, drop?.slice(prefix.length), { observed });
  });
  return { valid, dropped, unclear, checks };
}
