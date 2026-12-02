/** UI locale for dates and times — the app is Hebrew-only. */
export const LOCALE = 'he-IL';

export function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString(LOCALE, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function daysSince(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));
}

/** E.164 → local Israeli format (+972506839593 → 050-683-9593); other countries stay E.164. */
export function formatPhoneForDisplay(e164: string): string {
  const m = /^\+972(\d{8,9})$/.exec(e164);
  if (!m) return e164;
  const local = `0${m[1]}`;
  return local.length === 10
    ? `${local.slice(0, 3)}-${local.slice(3, 6)}-${local.slice(6)}` // mobile: 050-683-9593
    : `${local.slice(0, 2)}-${local.slice(2, 5)}-${local.slice(5)}`; // landline: 03-683-9359
}

/**
 * Auto-enrolled WhatsApp clients keep their raw E.164 number as their name
 * until a board match (or the accountant) renames them — render those in
 * local format too. Anything that isn't a bare phone number passes through.
 */
export function displayClientName(name: string): string {
  return /^\+\d{9,15}$/.test(name) ? formatPhoneForDisplay(name) : name;
}

/**
 * What identifies the client to the accountant. WhatsApp-only clients
 * (auto-enrolled by inbound-only agents) carry a synthetic
 * `wa-<digits>@wa.invalid` mailbox — show their phone number instead.
 */
export function contactLabel(client: { email_address: string; wa_phone: string | null }): string {
  if (client.email_address.endsWith('@wa.invalid') && client.wa_phone) return formatPhoneForDisplay(client.wa_phone);
  return client.email_address;
}

/**
 * An ID number (ת"ז) as shown on the details tab (openspec
 * `client-details-identifiers`): digits only, padded with leading zeros to 9
 * digits — a monday cell often drops the leading zero. A longer value is left
 * as it is; a value with no digit gives ''. Same rule as the server's
 * normalizeIdNumber (verifyChecks.ts).
 */
export function idNumberForDisplay(value: string | null | undefined): string {
  const digits = (value ?? '').replace(/\D/g, '');
  if (digits === '') return '';
  const significant = digits.replace(/^0+/, '');
  if (significant.length > 9) return digits;
  return significant.padStart(9, '0');
}

/** A file number as compared in the search (openspec `client-search`): no spaces or dashes, lowercase. */
export function normalizeFileNumber(value: string | null | undefined): string {
  return (value ?? '').replace(/[\s\-–—]/g, '').toLowerCase();
}

/**
 * The sidebar search rule: the query (trimmed, lowercase) is a substring of the
 * name, the email, the contact line, or the file number with spaces and
 * dashes ignored on both sides. An empty query matches every client.
 */
export function clientMatchesQuery(
  client: { name: string; email_address: string; wa_phone: string | null; agent_fields?: { file_number?: string } },
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (client.name.toLowerCase().includes(q) || client.email_address.toLowerCase().includes(q) || contactLabel(client).toLowerCase().includes(q)) return true;
  const digits = normalizeFileNumber(q);
  return digits !== '' && normalizeFileNumber(client.agent_fields?.file_number).includes(digits);
}

/**
 * "My clients" rule (openspec `client-search`, my-clients-filter): the client's
 * stored tax advisor email equals the signed-in email, ignoring case and
 * surrounding spaces. False when either side is missing.
 */
export function isAssignedTo(
  client: { agent_fields?: { tax_advisor?: { email: string | null } } },
  email: string | null | undefined,
): boolean {
  const mine = email?.trim().toLowerCase() ?? '';
  const advisor = client.agent_fields?.tax_advisor?.email?.trim().toLowerCase() ?? '';
  return mine !== '' && advisor === mine;
}

/** The picker's choice (openspec `client-search`, sidebar-advisor-picker): 'all', 'me', or one advisor's key. */
export type AdvisorChoice = string;

type AdvisedClient = { agent_fields?: { tax_advisor?: { name?: string; email: string | null } } };

/**
 * One advisor = one key: the lower-cased email, or `name:<name>` for an
 * advisor stored without an email. '' when the client has no stored advisor.
 */
export function advisorKeyOf(client: AdvisedClient): string {
  const advisor = client.agent_fields?.tax_advisor;
  if (!advisor) return '';
  const email = advisor.email?.trim().toLowerCase() ?? '';
  if (email) return email;
  const name = advisor.name?.trim() ?? '';
  return name ? `name:${name}` : '';
}

/**
 * The "other advisors" of the picker: everyone stored as tax advisor on at
 * least one client, once each, without the signed-in person, by name (Hebrew order).
 */
export function advisorOptionsOf(clients: AdvisedClient[], meEmail: string | null | undefined): { key: string; name: string }[] {
  const mine = meEmail?.trim().toLowerCase() ?? '';
  const names = new Map<string, string>();
  for (const client of clients) {
    const key = advisorKeyOf(client);
    if (key === '' || key === mine || names.has(key)) continue;
    const advisor = client.agent_fields?.tax_advisor;
    names.set(key, advisor?.name?.trim() || advisor?.email?.trim() || key);
  }
  return [...names.entries()].map(([key, name]) => ({ key, name })).sort((a, b) => a.name.localeCompare(b.name, 'he'));
}

/** Whether the client is listed under the picker's choice. A client with no advisor is listed only under 'all'. */
export function isAdvisedBy(client: AdvisedClient, choice: AdvisorChoice, meEmail: string | null | undefined): boolean {
  if (choice === 'all') return true;
  if (choice === 'me') return isAssignedTo(client, meEmail);
  return advisorKeyOf(client) === choice;
}

/**
 * The doc-collector agent stopped chasing because the collection due date
 * passed and handed the client off to the accountant.
 */
export function isOverdueStopped(client: {
  goal_status: 'pending' | 'complete';
  agent_fields: { overdue_stopped_at?: string };
}): boolean {
  return client.goal_status === 'pending' && typeof client.agent_fields?.overdue_stopped_at === 'string';
}

/**
 * The client declined the WhatsApp collection (openspec `client-decline`):
 * the agent stopped and handed the client off to the accountant.
 */
export function isDeclined(client: { goal_status: 'pending' | 'complete'; agent_fields: { declined_at?: string } }): boolean {
  return client.goal_status === 'pending' && typeof client.agent_fields?.declined_at === 'string';
}

/** The client dot's state (openspec `client-status-indicator`); the CSS class is the state with `_` → `-`. */
export type ClientDotState = 'refused' | 'done' | 'window_ended' | 'in_progress';

/**
 * One rule for the dot in the sidebar and the overview list: red when the
 * client refused, green when every document was collected, orange when the
 * collection window ended with documents missing, blue otherwise (still
 * collecting). Precedence refused > done > window ended > in progress; a
 * missing flag counts as false.
 */
export function clientDotState(client: { goal_status: 'pending' | 'complete'; overdueStopped?: boolean; declined?: boolean }): ClientDotState {
  if (client.declined === true && client.goal_status === 'pending') return 'refused';
  if (client.goal_status === 'complete') return 'done';
  if (client.overdueStopped === true) return 'window_ended';
  return 'in_progress';
}

export function clientDotClass(state: ClientDotState): string {
  return state.replace('_', '-');
}

/** The color the accountant sees for a dot state (openspec `client-search`, status control): one color per state. */
export type DotColor = 'blue' | 'green' | 'orange' | 'red';
/** The status control's choice: a color, or everyone. */
export type DotFilter = 'all' | DotColor;

export function dotColorOf(state: ClientDotState): DotColor {
  if (state === 'refused') return 'red';
  if (state === 'window_ended') return 'orange';
  if (state === 'done') return 'green';
  return 'blue';
}

/** How many clients of the loaded list each control button stands for. */
export function countByDotColor(states: ClientDotState[]): Record<DotFilter, number> {
  const counts: Record<DotFilter, number> = { all: states.length, blue: 0, green: 0, orange: 0, red: 0 };
  for (const s of states) counts[dotColorOf(s)] += 1;
  return counts;
}

/** "YYYY-MM-DD" → localized date, without a time-of-day. */
export function formatDateOnly(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString(LOCALE, { dateStyle: 'medium' });
}

/** Human file size for attachment rows/chips; size_bytes arrives as a string from pg. */
export function formatFileSize(bytes: string): string {
  const n = Number(bytes);
  if (!Number.isFinite(n)) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** Compact USD amount for LLM costs, which range from fractions of a cent upward. */
export function formatUsd(value: number): string {
  if (value > 0 && value < 0.0001) return '<$0.0001';
  return `$${value.toFixed(value >= 1 ? 2 : 4)}`;
}

/** Compact count for token totals (1.3K / 4.2M), localized. */
export function formatCompact(value: number): string {
  return new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

const PURPOSE_ACRONYMS = new Set(['llm', 'ocr', 'pdf', 'id', 'api']);

/** `injection_detection_llm` → "Injection Detection LLM" — the label of a stage key with no explicit entry. */
export function humanizePurpose(purpose: string): string {
  return purpose
    .split('_')
    .filter(Boolean)
    .map((w) => (PURPOSE_ACRONYMS.has(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}
