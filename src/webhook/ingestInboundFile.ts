import * as clientFiles from '../db/queries/clientFiles.js';
import type { ClientFileRow } from '../db/types.js';
import { uploadBlob } from '../storage/blob.js';
import { recordAudit } from '../audit/audit.js';
import { analyzeStoredFile } from './analyzeStoredFile.js';
import { INGEST_ATTEMPTS } from './ingestRetry.js';
import {
  ingestInboundFileWith,
  type InboundFileContext,
  type InboundFileDeps,
  type InboundFileItem,
} from './ingestInboundFileCore.js';

export type { InboundFileContext, InboundFileItem } from './ingestInboundFileCore.js';

const deps: InboundFileDeps = {
  uploadBlob,
  insertIfNew: clientFiles.insertIfNew,
  analyze: analyzeStoredFile,
  recordAudit,
  retry: INGEST_ATTEMPTS,
};

/** The production wiring of `ingestInboundFileWith` (see ingestInboundFileCore.ts). */
export function ingestInboundFile(ctx: InboundFileContext, item: InboundFileItem): Promise<ClientFileRow | null> {
  return ingestInboundFileWith(ctx, item, deps);
}
