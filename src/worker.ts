import http from 'node:http';
import { APP_VERSION } from './config/appVersion.js';
import { createSendMessageWorker } from './queue/sendMessageWorker.js';
import { resyncScheduledJobs } from './queue/resyncScheduledJobs.js';
import { createOverdueScanWorker, ensureHandoffNoticeScheduler, ensureOverdueScanScheduler, ensureTeamQuestionReminderScheduler } from './queue/overdueScanWorker.js';
import { createClientImportScanWorker, ensureClientImportScanScheduler } from './queue/clientImportScanWorker.js';
import { createDocumentFetchWorker, sweepOrphanedDocumentFetchSessions } from './queue/documentFetchWorker.js';
import { createAnomalyScanWorker, ensureAnomalyScanScheduler } from './queue/anomalyScanWorker.js';
import { createDebugCleanupWorker, ensureDebugCleanupScheduler } from './queue/debugCleanupWorker.js';
import { createReplanWorker, recoverLostReplans } from './queue/replanWorker.js';
import { createOutageProbeWorker, ensureOutageProbeScheduler } from './queue/outageProbeWorker.js';
import { createCacheBlockMapWorker, enqueueMissingCacheBlockMapJobs } from './queue/cacheBlockMapWorker.js';
import { env } from './config/env.js';
import { runOverdueScan } from './agents/declarationOfCapital/overdueScan.js';
import { runClientImportScan } from './agents/shared/clientImportScan.js';
import { publishProxyHosts } from './agents/declarationOfCapital/documentFetch/fetchRoute.js';
import { logger } from './util/logger.js';

// App Service (unlike Container Apps) probes the container's port and restarts
// containers that never listen; the worker has no HTTP role, so expose a bare
// health endpoint only where the platform demands one.
if (env.WORKER_HEALTH_PORT) {
  http
    .createServer((req, res) => {
      if (req.url === '/healthz' || req.url === '/') {
        // The sha lets the deploy workflow wait for THIS build to answer —
        // during a container swap the old build keeps serving 200s.
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: true, sha: APP_VERSION }));
        return;
      }
      res.writeHead(404);
      res.end();
    })
    .listen(env.WORKER_HEALTH_PORT, () => logger.info('worker health listener up', { port: env.WORKER_HEALTH_PORT }));
}

// The web app draws the outbound-route switches from this (openspec
// `admin-fetch-proxy-toggle`): host and port only, the secrets stay here.
publishProxyHosts().catch((err) => logger.error('publishing the fetch proxy hosts failed', err));

await resyncScheduledJobs();
const worker = createSendMessageWorker();
logger.info('send_email worker started');

const replanWorker = createReplanWorker();
logger.info('replan worker started');
// A turn that was waiting for its deferred re-plan when Redis lost the job.
recoverLostReplans().catch((err) => logger.error('boot replan recovery failed', err));

await ensureOverdueScanScheduler();
await ensureHandoffNoticeScheduler();
await ensureTeamQuestionReminderScheduler();
const overdueWorker = createOverdueScanWorker();
logger.info('overdue_scan worker started (overdue scan 00:10, handoff notice 09:00, team question reminder 09:00)');
// Catch-up scan: covers the worker being down at the daily cron moment.
runOverdueScan().catch((err) => logger.error('boot overdue scan failed', err));

await ensureClientImportScanScheduler();
const clientImportScanWorker = createClientImportScanWorker();
logger.info('client_import_scan worker started');
// Catch-up sweep, same rationale; already-enrolled clients make re-runs no-ops.
runClientImportScan().catch((err) => logger.error('boot client import scan failed', err));

await ensureAnomalyScanScheduler();
const anomalyScanWorker = createAnomalyScanWorker();
logger.info('anomaly_scan worker started');

await ensureOutageProbeScheduler();
const outageProbeWorker = createOutageProbeWorker();
logger.info('outage_probe worker started');

await ensureDebugCleanupScheduler();
const debugCleanupWorker = createDebugCleanupWorker();
logger.info('debug_cleanup worker started');

const cacheBlockMapWorker = createCacheBlockMapWorker();
logger.info('cache_block_map worker started');
// The calls with no cache map yet (openspec `planner-cache-block-map`): the old calls on the first start after the deploy, none afterwards.
enqueueMissingCacheBlockMapJobs().catch((err) => logger.error('boot cache map run failed', err));

const documentFetchWorker = createDocumentFetchWorker();
logger.info('document_fetch worker started');
// Any live-browser session in the DB was orphaned by the last restart (pages are in-memory).
sweepOrphanedDocumentFetchSessions().catch((err) => logger.error('boot document-fetch sweep failed', err));

async function shutdown(): Promise<void> {
  logger.info('shutting down worker...');
  await Promise.all([
    worker.close(),
    replanWorker.close(),
    outageProbeWorker.close(),
    overdueWorker.close(),
    clientImportScanWorker.close(),
    anomalyScanWorker.close(),
    debugCleanupWorker.close(),
    cacheBlockMapWorker.close(),
    documentFetchWorker.close(),
  ]);
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
