import { pool } from '../pool.js';
import type { AnswerSource, ClientAnswerRow } from '../types.js';

/**
 * The client's answers to the predefined intake questions of its agent type
 * (openspec `intake-questions`, migration 093). One row per (client, question).
 */

export interface NewClientAnswer {
  clientId: string;
  questionKey: string;
  /** The whole answer in readable Hebrew. */
  answer: string;
  optionIds: readonly string[];
  freeText: string;
  source: AnswerSource;
  quote: string;
  /** The inbound message the quote was found in. */
  messageId: string | null;
}

/** Every stored answer of the client, oldest first. */
export async function listForClient(clientId: string): Promise<ClientAnswerRow[]> {
  const { rows } = await pool.query<ClientAnswerRow>('SELECT * FROM client_answers WHERE client_id = $1 ORDER BY created_at, id', [clientId]);
  return rows;
}

/**
 * Stores the answer to one question, replacing an earlier answer to the same
 * question. Returns the stored row and the answer it replaced (null for a
 * first answer). One statement: the earlier answer is read from the
 * statement's snapshot, before the write. The planner run that writes answers
 * holds the client lock, so one client never has two writers.
 */
export async function upsert(a: NewClientAnswer): Promise<{ row: ClientAnswerRow; previousAnswer: string | null }> {
  const { rows } = await pool.query<ClientAnswerRow & { previous_answer: string | null }>(
    `WITH previous AS (
       SELECT answer FROM client_answers WHERE client_id = $1 AND question_key = $2
     ), written AS (
       INSERT INTO client_answers (client_id, question_key, answer, quote, message_id, option_ids, free_text, source)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (client_id, question_key)
       DO UPDATE SET answer = EXCLUDED.answer, quote = EXCLUDED.quote, message_id = EXCLUDED.message_id,
         option_ids = EXCLUDED.option_ids, free_text = EXCLUDED.free_text, source = EXCLUDED.source, updated_at = now()
       RETURNING *
     )
     SELECT written.*, (SELECT answer FROM previous) AS previous_answer FROM written`,
    [a.clientId, a.questionKey, a.answer, a.quote, a.messageId, a.optionIds, a.freeText, a.source],
  );
  const { previous_answer: previousAnswer, ...row } = rows[0]!;
  return { row: row as ClientAnswerRow, previousAnswer };
}

/** Takes one answer back: the "to correct" reply to the summary, once a correction was recorded (openspec `questionnaire-conversation`). */
export async function remove(clientId: string, questionKey: string): Promise<void> {
  await pool.query('DELETE FROM client_answers WHERE client_id = $1 AND question_key = $2', [clientId, questionKey]);
}
