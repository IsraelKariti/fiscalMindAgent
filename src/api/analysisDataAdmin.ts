import type { RequestHandler } from 'express';
import { DATA_PAGES, dataPage, describePages } from './analysisData/index.js';
import { readQuery } from './analysisData/paging.js';
import { runPage, TooSlowError } from './analysisData/run.js';

/**
 * The routes of the data pages for analysis (openspec capability
 * `analysis-data`): rows with no personal data, for a person's own script.
 * Each data page has its own route in router.ts, guarded by its `data.*`
 * permission. Every route here only reads.
 */

/** What a request with a parameter the server cannot use gets. */
export const BAD_PARAMETER = 'bad_parameter';
/** What a request the time limit stopped gets. */
export const TOO_SLOW = 'too_slow';

/**
 * GET /api/admin/analysis-data — the data pages this person may read: their
 * addresses, filters and columns. A full admin gets every page; a limited
 * admin gets the pages whose permission he holds, so an empty list when he
 * holds none. The guard of the route (requireAnyAdmin) read his rows.
 */
export const adminListAnalysisData: RequestHandler = (req, res) => {
  const held = DATA_PAGES.filter((page) => req.adminLevel === 'full' || req.adminPermissions?.has(page.permission) === true);
  res.json(describePages(held));
};

/**
 * GET /api/admin/analysis-data/<name> — the rows of one data page, oldest
 * first, in pages. `read` is the query runner; only a test passes another.
 */
export function adminReadAnalysisData(name: string, read: typeof runPage = runPage): RequestHandler {
  const page = dataPage(name);
  if (!page) throw new Error(`no data page named ${name}`);
  return async (req, res) => {
    const query = readQuery(req.query, page);
    if (!query.ok) {
      res.status(400).json({ error: query.refusal.error, code: BAD_PARAMETER, parameter: query.refusal.parameter });
      return;
    }
    try {
      res.json(await read(page, query.filters));
    } catch (err) {
      if (!(err instanceof TooSlowError)) throw err;
      res.status(503).json({ error: 'The request took too long and was stopped. Ask again with narrower dates (from, to) or one client.', code: TOO_SLOW });
    }
  };
}
