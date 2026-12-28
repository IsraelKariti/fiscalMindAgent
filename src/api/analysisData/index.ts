import { agentsPage } from './pages/agents.js';
import { clientsPage } from './pages/clients.js';
import { documentEventsPage } from './pages/documentEvents.js';
import { documentsPage } from './pages/documents.js';
import { filesPage } from './pages/files.js';
import { llmCallsPage } from './pages/llmCalls.js';
import { messagesPage } from './pages/messages.js';
import { websiteDownloadsPage } from './pages/websiteDownloads.js';
import { DEFAULT_LIMIT, ID_FILTERS, MAX_LIMIT } from './paging.js';
import type { ColumnKind, DataPage } from './types.js';

/**
 * The data pages for analysis (openspec capability `analysis-data`), in the
 * order the list shows them. Pure: the query runs in run.ts.
 *
 * A data page changes only in its definition file (pages/<name>.ts), together
 * with the approved column list of tests/analysisDataDb.test.ts and
 * docs/analysis-data.md. Each page has its own route in src/api/router.ts,
 * guarded by the permission of the definition
 * (tests/analysisDataPages.test.ts).
 */
export const DATA_PAGES: readonly DataPage[] = [
  llmCallsPage,
  agentsPage,
  clientsPage,
  messagesPage,
  documentsPage,
  documentEventsPage,
  filesPage,
  websiteDownloadsPage,
];

/** The address of the list of data pages, and of one data page, under /api. */
export const LIST_PATH = '/admin/analysis-data';
export const pathOf = (page: Pick<DataPage, 'name'>): string => `${LIST_PATH}/${page.name}`;

export function dataPage(name: string): DataPage | undefined {
  return DATA_PAGES.find((page) => page.name === name);
}

export interface DescribedPage {
  name: string;
  rowIs: string;
  /** The address of the page, from the root of the site. */
  address: string;
  permission: string;
  /** The column the `from` and `to` filters apply to, and the order of the rows. */
  timeColumn: string;
  /** The id filters this page accepts. `from`, `to`, `limit` and `after` work on every page. */
  filters: string[];
  columns: { name: string; kind: ColumnKind; meaning: string }[];
}

export interface DescribedList {
  howToRead: string[];
  defaultLimit: number;
  maxLimit: number;
  pages: DescribedPage[];
}

const HOW_TO_READ: readonly string[] = [
  'Every page answers GET only, with JSON: { page, columns, rows, next }. Nothing can be changed through these pages.',
  'Rows come oldest first, by the timeColumn of the page.',
  `One reply holds at most \`limit\` rows (default ${DEFAULT_LIMIT}, maximum ${MAX_LIMIT}). When \`next\` is not null, send it back unchanged as \`after\` to get the rows that follow. Stop when \`next\` is null.`,
  'Filters, each optional: accountantId, agentInstanceId, clientId (ids), from and to (a day like 2026-03-01, or a moment with its time zone like 2026-03-01T08:00:00Z; a day in `to` includes the whole day, UTC). An unknown parameter or a bad value is refused with status 400 and the name of the parameter.',
  'A request that runs too long is stopped with status 503 and the code too_slow: ask again with narrower dates.',
  'People are ids only: no page holds a name, a phone, an email address, the text of a message or the content of a file.',
  'Test clients (isTest) and deleted clients (deletedAt) are in the pages: see the page clients, and leave them out of real numbers.',
  'All dates are UTC. Costs are US dollars.',
];

/** The list a script reads first: the pages a person may read, each with its address, its filters and its columns. */
export function describePages(pages: readonly DataPage[]): DescribedList {
  return {
    howToRead: [...HOW_TO_READ],
    defaultLimit: DEFAULT_LIMIT,
    maxLimit: MAX_LIMIT,
    pages: pages.map((page) => ({
      name: page.name,
      rowIs: page.rowIs,
      address: `/api${pathOf(page)}`,
      permission: page.permission,
      timeColumn: page.timeColumn,
      filters: ID_FILTERS.filter((name) => page.filters[name] !== null),
      columns: page.columns.map(({ name, kind, meaning }) => ({ name, kind, meaning })),
    })),
  };
}
