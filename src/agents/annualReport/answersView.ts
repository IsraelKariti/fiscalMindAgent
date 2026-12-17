import type { AnswerSource, ClientAnswerRow } from '../../db/types.js';
import type { IntakeQuestion } from '../shared/collectorProfileTypes.js';
import { chosenOptions, dueQuestions, givenAnswersOf, parentKeyOf, questionText } from './questionnaire.js';

/** One question of the client as the answers tab shows it (openspec `client-answers-tab`). */
export interface ClientAnswerView {
  key: string;
  question: string;
  /** The main question this one follows up on; null for a main question. */
  parentKey: string | null;
  /** The whole stored answer in readable Hebrew, or null while the client has not answered. */
  answer: string | null;
  /** The texts of the chosen options. */
  options: string[];
  /** Whether every chosen option says "no" or "none of these"; false without a chosen option. */
  negative: boolean;
  /** The free-text answer, or what the client added beyond the options; '' = nothing. */
  freeText: string;
  /** How the answer was given; null when unanswered. */
  source: AnswerSource | null;
  /** The client's own words; null when unanswered or tapped. */
  quote: string | null;
  /** The message the answer was given in; null when unanswered or the message is gone. */
  messageId: string | null;
  /** When the answer was last stored (ISO). */
  answeredAt: string | null;
}

/** Where the questionnaire stands, for the header of the tab. */
export interface QuestionnaireView {
  status: 'not_started' | 'in_progress' | 'waiting_approval' | 'approved';
  approvedAt: string | null;
}

/** WhatsApp's bold marks belong to the message, not to the page. */
const withoutBold = (text: string): string => text.replace(/\*([^*\n]+)\*/g, '$1');

/**
 * The questions that are asked of this client, in the fixed order and in the
 * words the client was asked them, joined with the stored answers; and the
 * state of the questionnaire. Pure. A question that is not due is left out
 * with its answer.
 */
export function answersView(
  questions: readonly IntakeQuestion[],
  rows: readonly ClientAnswerRow[],
  taxYear: number,
  approvedAt: Date | null,
): { answers: ClientAnswerView[]; questionnaire: QuestionnaireView } {
  const stored = new Map(rows.map((r) => [r.question_key, r]));
  const given = givenAnswersOf(rows);
  const answers = dueQuestions(questions, given).map((q): ClientAnswerView => {
    const row = stored.get(q.key);
    const chosen = row ? chosenOptions(q, row.option_ids) : [];
    return {
      key: q.key,
      question: withoutBold(questionText(q, given, taxYear)),
      parentKey: parentKeyOf(q),
      answer: row?.answer ?? null,
      options: chosen.map((o) => o.labelHe),
      negative: chosen.length > 0 && chosen.every((o) => o.none === true || o.id === 'no'),
      freeText: row?.free_text ?? '',
      source: row?.source ?? null,
      quote: row && row.source !== 'tap' ? row.quote : null,
      messageId: row?.message_id ?? null,
      answeredAt: row ? new Date(row.updated_at).toISOString() : null,
    };
  });
  const answered = answers.filter((a) => a.answer !== null).length;
  const status = approvedAt ? 'approved' : answered === 0 ? 'not_started' : answered < answers.length ? 'in_progress' : 'waiting_approval';
  return { answers, questionnaire: { status, approvedAt: approvedAt ? new Date(approvedAt).toISOString() : null } };
}
