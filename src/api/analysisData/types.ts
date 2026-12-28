/**
 * The data pages for analysis (openspec capability `analysis-data`): rows with
 * no personal data that a person's script reads through the admin API. One
 * data page = one definition = one file in `pages/`. The reply, the list of
 * pages (GET /api/admin/analysis-data) and the tests all read the definition,
 * so they cannot differ.
 *
 * Pure: no import of the database, so a unit test can load every definition.
 */

/**
 * What a value of a column is. The reply is built by `valueOf` (values.ts),
 * which lets through only a value of the kind, so a column can never carry a
 * free text or a whole JSON value by mistake:
 * - `id`: a uuid. Anything else becomes null.
 * - `code`: one word of a fixed list of the platform (a status, a type key, a
 *   model name). A text that is not shaped like a code becomes `other`.
 * - `code_list`: a list of codes.
 * - `yes_no`: true or false.
 * - `date`: a moment (ISO 8601, UTC), or a day (`YYYY-MM-DD`).
 * - `number`: a count, a duration in milliseconds, a size in bytes.
 * - `money`: a cost in US dollars.
 */
export type ColumnKind = 'id' | 'code' | 'code_list' | 'yes_no' | 'date' | 'number' | 'money';

export interface DataColumn {
  /** The name of the column in the reply (camelCase, as the other admin replies). */
  name: string;
  kind: ColumnKind;
  /** One English line that says what the column means. Its reader is the analyst's AI assistant. */
  meaning: string;
  /** The SQL expression of the column. It names its table by the alias of `from`. Never `*`, never a whole JSON column. */
  sql: string;
}

/** The filters that name a row of another table. The dates and the paging are the same for every page. */
export type IdFilter = 'accountantId' | 'agentInstanceId' | 'clientId';

/** The permission of the catalog that opens a data page (src/api/permissions/catalog.ts, group `data`). */
export type DataPermission = 'data.usage' | 'data.clients' | 'data.documents' | 'data.downloads';

export interface DataPage {
  /** The name in the address: /api/admin/analysis-data/<name>. */
  name: string;
  permission: DataPermission;
  /** One English sentence that says what one row is. */
  rowIs: string;
  columns: readonly DataColumn[];
  /** `FROM ...` with its joins. Every table has an alias. */
  from: string;
  /** A fixed condition of the page (which steps are document events), or none. */
  where?: string;
  /** The column of the reply that is the main date of a row: the dates filter it and the rows are ordered by it. */
  timeColumn: string;
  /** The SQL of that date (a `timestamptz`, never null). */
  timeSql: string;
  /** The SQL that tells two rows of the same moment apart (unique per row), and its type. */
  tieSql: string;
  tieType: 'uuid' | 'text';
  /** The SQL each id filter compares with, or null when the page cannot apply the filter (then the request is refused). */
  filters: Readonly<Record<IdFilter, string | null>>;
}
