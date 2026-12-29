// The fictional people of the sample of the app (openspec `visual-permissions`).
// Every name is invented, every address ends in @example.com, and every phone
// number is in the +972 50-000-00xx range, which nobody holds.

/** A date some days before now, so the sample never looks old. */
export function daysAgo(days: number, hour = 10, minute = 0): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

/** A date some minutes before now. */
export function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

/** A date some days after now. */
export function daysAhead(days: number, hour = 10, minute = 0): string {
  return daysAgo(-days, hour, minute);
}

/** The last tax year that ended, as the app picks it by default. */
export const SAMPLE_TAX_YEAR = new Date().getFullYear() - 1;

/** The admin who looks at the sample: the address in its top bar. */
export const SAMPLE_VIEWER = { id: '00000000-0000-4000-8000-0000000000a0', email: 'admin@example.com' };

/** The ids of the fictional accountants. */
export const ACCOUNTANT_ID = {
  dana: '00000000-0000-4000-8000-000000000001',
  yossi: '00000000-0000-4000-8000-000000000002',
  michal: '00000000-0000-4000-8000-000000000003',
  noa: '00000000-0000-4000-8000-000000000005',
} as const;

/** The ids of their agents. An address of the account needs the form of a real id. */
export const AGENT_ID = {
  danaCapital: '00000000-0000-4000-8000-000000000101',
  danaAnnual: '00000000-0000-4000-8000-000000000102',
  yossiCapital: '00000000-0000-4000-8000-000000000201',
} as const;

/** The address of the agents' mail in the sample. */
export const SAMPLE_EMAIL_DOMAIN = 'agents.example.com';
