/**
 * Removes from blob storage the files of the first version's annual report
 * clients (openspec `annual-report-agent`). Migration 094 deleted those
 * clients and saved the blob keys of their files in `blob_purge_queue`; this
 * script deletes each blob and then its queue row. Safe to run again: a blob
 * that is already gone counts as removed.
 *
 *   npx tsx scripts/purgeAnnualReportBlobs.ts            # lists the keys, deletes nothing
 *   npx tsx scripts/purgeAnnualReportBlobs.ts --delete   # deletes the blobs
 *
 * Run it once per environment, with that environment's DATABASE_URL and
 * storage settings. A key that a live file row still uses is never deleted.
 */
import { pool } from '../src/db/pool.js';
import { deleteBlob } from '../src/storage/blob.js';

const REASON = '094_annual_report_fresh_start';

async function main(): Promise<void> {
  const remove = process.argv.includes('--delete');
  const { rows } = await pool.query<{ blob_key: string; in_use: boolean }>(
    `SELECT q.blob_key, EXISTS (SELECT 1 FROM document_files f WHERE f.blob_key = q.blob_key) AS in_use
     FROM blob_purge_queue q WHERE q.reason = $1 ORDER BY q.blob_key`,
    [REASON],
  );
  console.log(`${rows.length} blob key(s) queued by migration 094${remove ? '' : ' (listing only; pass --delete to remove them)'}`);
  let removed = 0;
  let failed = 0;
  for (const row of rows) {
    if (row.in_use) {
      console.log(`skip (a file row still uses it): ${row.blob_key}`);
      continue;
    }
    if (!remove) {
      console.log(row.blob_key);
      continue;
    }
    try {
      await deleteBlob(row.blob_key);
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status !== 404) {
        failed += 1;
        console.error(`failed: ${row.blob_key}: ${err instanceof Error ? err.message : String(err)}`);
        continue;
      }
    }
    await pool.query('DELETE FROM blob_purge_queue WHERE blob_key = $1', [row.blob_key]);
    removed += 1;
  }
  if (remove) console.log(`removed ${removed}, failed ${failed}`);
  await pool.end();
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
