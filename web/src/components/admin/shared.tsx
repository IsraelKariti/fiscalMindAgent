import type { Accountant, AccountantStaffMember, WhitelistEntry } from '../../api';
import { useT } from '../../i18n';

/**
 * Which provider serves a model id — the same prefix rule as the server's
 * providerForModel. Used to offer only other-provider models as a stage's
 * backup (openspec `llm-model-settings`); the server stays the authority.
 */
export function providerOfModel(model: string): 'gemini' | 'openai' | 'anthropic' {
  if (model.startsWith('gpt-')) return 'openai';
  if (model.startsWith('claude-')) return 'anthropic';
  return 'gemini';
}

/** Display names for the pickable model ids (brand names, not translated). */
export const MODEL_LABELS: Record<string, string> = {
  'gemini-2.5-flash': 'Gemini 2.5 Flash',
  'gemini-2.5-flash-lite': 'Gemini 2.5 Flash-Lite',
  'gemini-3-flash-preview': 'Gemini 3 Flash (Preview)',
  'gemini-3.1-flash-lite': 'Gemini 3.1 Flash-Lite',
  'gemini-3.5-flash': 'Gemini 3.5 Flash',
  'gemini-3.5-flash-lite': 'Gemini 3.5 Flash-Lite',
  'gemini-3.6-flash': 'Gemini 3.6 Flash',
  'gemini-3.7-flash': 'Gemini 3.7 Flash',
  'gemini-2.5-pro': 'Gemini 2.5 Pro',
  'gemini-3.1-pro-preview': 'Gemini 3.1 Pro (Preview)',
  'gpt-5': 'GPT-5',
  'gpt-5-mini': 'GPT-5 Mini',
  'gpt-5-nano': 'GPT-5 Nano',
  'gpt-5-pro': 'GPT-5 Pro',
  'gpt-5.1': 'GPT-5.1',
  'gpt-5.2': 'GPT-5.2',
  'gpt-5.2-pro': 'GPT-5.2 Pro',
  'gpt-5.4': 'GPT-5.4',
  'gpt-5.4-mini': 'GPT-5.4 Mini',
  'gpt-5.4-nano': 'GPT-5.4 Nano',
  'gpt-5.4-pro': 'GPT-5.4 Pro',
  'gpt-5.5': 'GPT-5.5',
  'gpt-5.5-pro': 'GPT-5.5 Pro',
  'gpt-5.6-sol': 'GPT-5.6 Sol',
  'gpt-5.6-terra': 'GPT-5.6 Terra',
  'gpt-5.6-luna': 'GPT-5.6 Luna',
  'gpt-6-astra': 'GPT-6 Astra',
  'claude-opus-5-5': 'Claude Opus 5.5',
  'claude-opus-5': 'Claude Opus 5',
  'claude-sonnet-5-5': 'Claude Sonnet 5.5',
  'claude-sonnet-5': 'Claude Sonnet 5',
  'claude-haiku-5-5': 'Claude Haiku 5.5',
  'claude-opus-4-8': 'Claude Opus 4.8',
  'claude-opus-4-7': 'Claude Opus 4.7',
  'claude-opus-4-6': 'Claude Opus 4.6',
  'claude-sonnet-4-6': 'Claude Sonnet 4.6',
  'claude-opus-4-5': 'Claude Opus 4.5',
  'claude-sonnet-4-5': 'Claude Sonnet 4.5',
  'claude-haiku-4-5': 'Claude Haiku 4.5',
  'claude-opus-4-1': 'Claude Opus 4.1',
  'claude-opus-4-20250514': 'Claude Opus 4',
  'claude-sonnet-4-20250514': 'Claude Sonnet 4',
  'claude-3-7-sonnet-20250219': 'Claude Sonnet 3.7',
};

/**
 * One row per person: a whitelist entry, the signed-up user account behind it,
 * or both. Emails are the join key (whitelist entries are stored lowercase).
 */
export interface AccountantRow {
  email: string;
  name: string | null;
  /** Admin-entered Hebrew name of the accountant/firm — the name agents sign with. */
  hebrewName: string | null;
  whitelisted: boolean;
  user: Accountant | null;
}

export function buildAccountantRows(accountants: Accountant[], whitelist: WhitelistEntry[]): AccountantRow[] {
  const byEmail = new Map<string, AccountantRow>();
  for (const entry of whitelist) {
    byEmail.set(entry.email, {
      email: entry.email,
      name: entry.name,
      hebrewName: entry.hebrewName,
      whitelisted: true,
      user: null,
    });
  }
  for (const user of accountants) {
    const key = user.email.toLowerCase();
    const existing = byEmail.get(key);
    if (existing) {
      existing.user = user;
      existing.name = existing.name ?? user.name;
      existing.hebrewName = existing.hebrewName ?? user.hebrewName;
    } else {
      byEmail.set(key, {
        email: key,
        name: user.name,
        hebrewName: user.hebrewName,
        whitelisted: user.whitelisted,
        user,
      });
    }
  }
  return [...byEmail.values()];
}

/**
 * The first person on the accountant's staff list whose email or name holds
 * the search text (already trimmed and lowercased); null when none does.
 */
export function matchingStaff(row: AccountantRow, q: string): AccountantStaffMember | null {
  if (!q) return null;
  return (
    (row.user?.staff ?? []).find((s) => s.email.includes(q) || (s.name ?? '').toLowerCase().includes(q)) ?? null
  );
}

export type RowStatus = 'active' | 'invited' | 'none';

export function rowStatus(row: AccountantRow): RowStatus {
  if (!row.whitelisted) return 'none';
  // Invited accounts have a user row from the moment of activation (so the
  // admin can configure their agents) — "active" means they actually signed in.
  return row.user?.signedIn ? 'active' : 'invited';
}

/**
 * Selectable tax years: the current year (computed at render time) back 3
 * years, plus the already-configured year when it falls outside that window —
 * the select must always be able to display the stored value.
 */
export function taxYearOptions(configured: number | null): { value: string; label: string }[] {
  const currentYear = new Date().getFullYear();
  const years = [currentYear, currentYear - 1, currentYear - 2, currentYear - 3];
  if (configured !== null && !years.includes(configured)) years.push(configured);
  return years.sort((a, b) => b - a).map((year) => ({ value: String(year), label: String(year) }));
}

export function StatusBadge({ row }: { row: AccountantRow }) {
  const { t } = useT();
  const status = rowStatus(row);
  if (status === 'none') {
    return (
      <span className="badge badge-pending" title={t.noAccessTitle}>
        {t.noAccessBadge}
      </span>
    );
  }
  return status === 'active' ? (
    <span className="badge badge-success">{t.activeBadge}</span>
  ) : (
    <span className="badge badge-neutral" title={t.invitedTitle}>
      {t.invitedBadge}
    </span>
  );
}

