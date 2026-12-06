import type { ClientAnswerRow } from '../../db/types.js';
import type { IntakeQuestion } from '../shared/collectorProfileTypes.js';
import { renderQuestions } from './questions.js';

/** One intake question as the answers tab shows it (openspec `client-answers-tab`). */
export interface ClientAnswerView {
  key: string;
  question: string;
  /** The stored answer, or null while the client has not answered. */
  answer: string | null;
  /** The client's own words. */
  quote: string | null;
  /** The message the quote was found in; null when unanswered or the message is gone. */
  messageId: string | null;
  /** When the answer was last stored (ISO). */
  answeredAt: string | null;
}

/**
 * The question list of the type, in its fixed order and with the year
 * rendered, joined with the client's stored answers. Pure. An answer whose
 * key is no longer a question of the type is left out.
 */
export function answersView(questions: readonly IntakeQuestion[], answers: readonly ClientAnswerRow[], taxYear: number): ClientAnswerView[] {
  const stored = new Map(answers.map((a) => [a.question_key, a]));
  return renderQuestions(questions, taxYear).map((q) => {
    const row = stored.get(q.key);
    return {
      key: q.key,
      question: q.text,
      answer: row?.answer ?? null,
      quote: row?.quote ?? null,
      messageId: row?.message_id ?? null,
      answeredAt: row ? new Date(row.updated_at).toISOString() : null,
    };
  });
}
