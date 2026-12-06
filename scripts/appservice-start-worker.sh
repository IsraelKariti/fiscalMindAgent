#!/bin/sh
# App Service worker entrypoint. App Service passes the startup command to
# `docker run` without shell interpretation, so `sh -c '... && ...'` chains
# break — this file holds the chain instead (startup command: sh /app/appservice-start-worker.sh).
set -e
node dist/scripts/migrate.js
if [ "$SEED_SANDBOX" = "1" ]; then
  node dist/scripts/seedSandbox.js
fi
# One-off cleanup after migration 094 (openspec `annual-report-agent`): App
# Service has no `exec`, so the app setting PURGE_ANNUAL_REPORT_BLOBS=1 runs it
# at the next start. Remove the setting afterwards. A failure never blocks the worker.
if [ "$PURGE_ANNUAL_REPORT_BLOBS" = "1" ]; then
  node dist/scripts/purgeAnnualReportBlobs.js --delete || echo "purgeAnnualReportBlobs failed (worker starts anyway)"
fi
exec node dist/src/worker.js
