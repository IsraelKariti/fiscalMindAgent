import { pool } from '../pool.js';

/**
 * The WhatsApp side of the annual report questionnaire (migration 104): the
 * reusable Twilio contents and, per WhatsApp Business Account, the ids of the
 * forms (openspec `whatsapp-question-forms`).
 */

export interface WaQuestionFormRow {
  waba_id: string;
  form_key: string;
  flow_id: string;
  definition_hash: string;
  updated_at: Date;
}

/** Every content SID by its kind. */
export async function contentSids(): Promise<Record<string, string>> {
  const { rows } = await pool.query<{ kind: string; content_sid: string }>('SELECT kind, content_sid FROM wa_question_contents');
  return Object.fromEntries(rows.map((r) => [r.kind, r.content_sid]));
}

export async function listForWaba(wabaId: string): Promise<WaQuestionFormRow[]> {
  const { rows } = await pool.query<WaQuestionFormRow>('SELECT * FROM wa_question_forms WHERE waba_id = $1 ORDER BY form_key', [wabaId]);
  return rows;
}

export async function listAll(): Promise<WaQuestionFormRow[]> {
  const { rows } = await pool.query<WaQuestionFormRow>('SELECT * FROM wa_question_forms ORDER BY waba_id, form_key');
  return rows;
}

/** Registers the form an admin published, or replaces its id. */
export async function upsert(form: { wabaId: string; formKey: string; flowId: string; definitionHash: string }): Promise<WaQuestionFormRow> {
  const { rows } = await pool.query<WaQuestionFormRow>(
    `INSERT INTO wa_question_forms (waba_id, form_key, flow_id, definition_hash) VALUES ($1, $2, $3, $4)
     ON CONFLICT (waba_id, form_key) DO UPDATE SET flow_id = EXCLUDED.flow_id, definition_hash = EXCLUDED.definition_hash, updated_at = now()
     RETURNING *`,
    [form.wabaId, form.formKey, form.flowId, form.definitionHash],
  );
  return rows[0]!;
}

export async function remove(wabaId: string, formKey: string): Promise<boolean> {
  const { rowCount } = await pool.query('DELETE FROM wa_question_forms WHERE waba_id = $1 AND form_key = $2', [wabaId, formKey]);
  return (rowCount ?? 0) > 0;
}
