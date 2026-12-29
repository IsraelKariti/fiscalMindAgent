// Fictional answers of the requests the admin shell itself sends on every screen
// (openspec `visual-permissions`): the red bar of a held model provider, and the
// two counts on the tabs. A screen's own file may answer the same path with
// more detail: the files of the screens come first in the table.
import type { LlmOutageState } from '../../api';
import type { Fixture } from '../sampleTransport';
import { minutesAgo } from './people';

/** One held provider, so the bar and its "retry now" button are part of the sample. */
const OUTAGE = {
  holds: {
    openai: { since: minutesAgo(42), kind: 'rate_limit', message: 'Rate limit reached (sample)', model: 'gpt-5.4-mini', lastProbeAt: minutesAgo(6), lastError: 'Rate limit reached (sample)' },
  },
  clientsWaiting: 2,
  accountantKeyHolds: [],
} satisfies LlmOutageState;

export const SHELL_FIXTURES: Fixture[] = [
  { path: '/admin/llm-outage', answer: OUTAGE },
  { path: '/admin/review/count', answer: { pendingCount: 2 } },
  { path: '/admin/alerts', answer: { alerts: [], openCount: 3 } },
];
