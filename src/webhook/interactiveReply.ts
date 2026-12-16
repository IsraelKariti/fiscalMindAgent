/**
 * What a client chose with a WhatsApp control, read from Twilio's webhook
 * fields (openspec `questionnaire-conversation`), pure. The real payloads are
 * the fixtures in tests/fixtures/.
 */

/** The choices of a form the client sent. */
export interface FormReply {
  /** The token the form was sent with; null when it did not come back. */
  token: string | null;
  /** The form's own key, as its definition sends it; null when absent. */
  formKey: string | null;
  optionIds: string[];
}

/** The id of a tapped button or a chosen list row; null for a typed message. */
export function tappedIdOf(params: Record<string, string | undefined>): string | null {
  return params['ButtonPayload']?.trim() || params['ListId']?.trim() || null;
}

/**
 * The text of the message as the client saw it. A chosen list row arrives with
 * its id as the Body and its text in `ListTitle`; a button with its text as the Body.
 */
export function readableBodyOf(params: Record<string, string | undefined>): string {
  return (params['ListId'] && params['ListTitle']?.trim()) || (params['Body'] ?? '');
}

/** The reply of a form (`InteractiveData`, a JSON text); null when the message is no form reply or cannot be read. */
export function formReplyOf(params: Record<string, string | undefined>): FormReply | null {
  const raw = params['InteractiveData'];
  if (!raw) return null;
  const data = findChoices(parseJson(raw));
  if (!data) return null;
  const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
  return { token: text(data['flow_token']), formKey: text(data['form']), optionIds: (data['choices'] as unknown[]).filter((id): id is string => typeof id === 'string') };
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** The object that holds the `choices` list, at the top or inside (Meta wraps it as a JSON text in `response_json`). */
function findChoices(value: unknown, depth = 0): Record<string, unknown> | null {
  const node = typeof value === 'string' && value.trim().startsWith('{') ? parseJson(value) : value;
  if (typeof node !== 'object' || node === null || depth > 5) return null;
  const record = node as Record<string, unknown>;
  if (Array.isArray(record['choices'])) return record;
  for (const inner of Object.values(record)) {
    const found = findChoices(inner, depth + 1);
    if (found) return found;
  }
  return null;
}
