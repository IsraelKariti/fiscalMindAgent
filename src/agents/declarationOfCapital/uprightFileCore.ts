import { createHash } from 'node:crypto';
import type { AuditEvent } from '../../audit/audit.js';
import type { ClientFileRow } from '../../db/types.js';
import type { GeminiUsage } from '../../llm/generate.js';
import { logger } from '../../util/logger.js';
import type { ReadPageOrientationResult } from './pageOrientation.js';
import { pageOrientationSkip, type PageOrientationCandidate } from './pageOrientationRules.js';
import type { PageTurn } from './uprightPdf.js';

/**
 * Stages page_orientation + validate_page_orientation and the turn of the
 * pages (openspec `upright-scanned-pages`), with every side effect injected:
 * this module imports no database, storage or model client, so the unit test
 * runs without a stack. `analyzeInboundFile.ts` wires the real dependencies.
 */

const PDF_CONTENT_TYPE = 'application/pdf';

/** The most pages one step row lists; a longer list is cut (the row also carries the count). */
const MAX_LISTED_PAGES = 200;

/** The client the file belongs to. */
export interface UprightFileContext {
  clientId: string;
  clientName: string;
  agentInstanceId: string | null;
  /** The accountant the model usage is counted for; null when there is none. */
  userId: string | null;
}

export interface UprightFileDeps {
  /** The page count and whether the file holds a font. Throws for a PDF the library cannot open (encrypted, damaged). */
  readPdfFacts: (bytes: Buffer) => Promise<{ pageCount: number; hasFonts: boolean }>;
  readPageOrientation: (
    bytes: Buffer,
    filename: string,
    pageCount: number,
    opts: { log: { userId: string | null; agentInstanceId: string | null; clientId: string; clientFileId: string; purpose: 'page_orientation' } },
  ) => Promise<ReadPageOrientationResult>;
  addUsage: (model: string, usage: GeminiUsage) => Promise<void>;
  uprightPdf: (bytes: Buffer, turns: readonly PageTurn[]) => Promise<Buffer>;
  uploadBlob: (key: string, body: Buffer, contentType: string) => Promise<void>;
  deleteBlob: (key: string) => Promise<void>;
  /** Returns true when the row changed (see clientFiles.setUprightCopy). */
  setUprightCopy: (id: string, copy: { blobKey: string; sizeBytes: number; sha256: string }) => Promise<boolean>;
  /** Resolves when the row is stored, so the steps of one file keep their order. */
  recordAudit: (e: AuditEvent) => Promise<void>;
  /** A held provider is not a failure of the stage: the file waits (the caller holds it). */
  isProviderHeld: (err: unknown) => boolean;
  /** Refreshes the client's "processing" stamp before the slow model call. */
  keepProcessing: () => Promise<void>;
}

/** Where the upright copy of a file is stored: next to the received file, in the client's own folder. */
export function uprightBlobKey(blobKey: string): string {
  return `${blobKey}.upright.pdf`;
}

/**
 * A scanned PDF whose pages are on their side is turned upright before it is
 * split and classified. Returns the bytes the rest of the analysis goes on
 * with: the upright bytes after a turn, else `body` itself. Any trouble in
 * the stage means "as received"; only a held provider is thrown.
 */
export async function uprightOrKeepAsReceivedWith(
  ctx: UprightFileContext,
  file: ClientFileRow,
  body: Buffer,
  deps: UprightFileDeps,
): Promise<Buffer> {
  const candidate: PageOrientationCandidate = {
    contentType: file.content_type,
    parentFileId: file.parent_file_id,
    originalBlobKey: file.original_blob_key ?? null,
    analysisStatus: file.analysis_status,
  };
  if (pageOrientationSkip(candidate) !== null) return body;
  try {
    const pdf = await deps.readPdfFacts(body).catch((err: unknown) => {
      logger.warn('pdf unreadable (encrypted or damaged) — skipping the page orientation step', { clientId: ctx.clientId, fileId: file.id, err: String(err) });
      return null;
    });
    if (pageOrientationSkip({ ...candidate, pdf }) !== null || pdf === null) return body;
    const pageCount = pdf.pageCount;

    await deps.keepProcessing();
    const { gate, usage, model } = await deps.readPageOrientation(body, file.filename, pageCount, {
      log: { userId: ctx.userId, agentInstanceId: ctx.agentInstanceId, clientId: ctx.clientId, clientFileId: file.id, purpose: 'page_orientation' },
    });
    await deps.addUsage(model, usage);
    await deps.recordAudit({
      actorType: 'system',
      action: 'validate_page_orientation',
      agentInstanceId: ctx.agentInstanceId,
      clientId: ctx.clientId,
      targetType: 'document_file',
      targetId: file.id,
      severity: gate.result ? 'info' : 'warning',
      detail: {
        clientName: ctx.clientName,
        filename: file.filename,
        result: gate.result,
        reason: gate.reason,
        pageCount,
        turnedPageCount: gate.proposed.length,
        // Page numbers and values of a fixed list only; a bounded list.
        turnedPages: gate.proposed.slice(0, MAX_LISTED_PAGES).map((p) => ({ page: p.page, side: p.side })),
        checks: gate.checks,
      },
    });
    if (!gate.result || gate.turns.length === 0) return body;
    return await turnPagesUprightWith(ctx, file, body, gate.turns, pageCount, deps);
  } catch (err) {
    if (deps.isProviderHeld(err)) throw err;
    logger.error('page orientation failed — the file goes on as received', err, { clientId: ctx.clientId, fileId: file.id });
    return body;
  }
}

/**
 * Turns the accepted pages and makes the upright copy the file the system
 * uses: the copy is stored next to the received file, and the row then points
 * to the copy and keeps where the received file is. Writes one step row
 * (`file.pages_turned`) per attempt. Never throws: a failed turn leaves the
 * file exactly as it was received and returns `body`.
 */
export async function turnPagesUprightWith(
  ctx: UprightFileContext,
  file: ClientFileRow,
  body: Buffer,
  turns: readonly PageTurn[],
  pageCount: number,
  deps: Pick<UprightFileDeps, 'uprightPdf' | 'uploadBlob' | 'deleteBlob' | 'setUprightCopy' | 'recordAudit'>,
): Promise<Buffer> {
  const record = (result: boolean, reason: 'cannot_turn' | 'store_failed' | null): Promise<void> =>
    deps.recordAudit({
      actorType: 'system',
      action: 'file.pages_turned',
      agentInstanceId: ctx.agentInstanceId,
      clientId: ctx.clientId,
      targetType: 'document_file',
      targetId: file.id,
      severity: result ? 'info' : 'warning',
      detail: {
        clientName: ctx.clientName,
        fileId: file.id,
        filename: file.filename,
        result,
        reason,
        pageCount,
        turnedPageCount: turns.length,
        pages: turns.slice(0, MAX_LISTED_PAGES).map((t) => ({ page: t.page, degrees: t.degrees })),
      },
    });

  let upright: Buffer;
  try {
    upright = await deps.uprightPdf(body, turns);
  } catch (err) {
    logger.warn('the pages could not be turned — the file stays as received', { clientId: ctx.clientId, fileId: file.id, err: String(err) });
    await record(false, 'cannot_turn');
    return body;
  }

  const blobKey = uprightBlobKey(file.blob_key);
  let changed: boolean;
  try {
    await deps.uploadBlob(blobKey, upright, PDF_CONTENT_TYPE);
    changed = await deps.setUprightCopy(file.id, {
      blobKey,
      sizeBytes: upright.length,
      sha256: createHash('sha256').update(upright).digest('hex'),
    });
  } catch (err) {
    // The row still points to the received file: the copy must not stay behind.
    await deps.deleteBlob(blobKey).catch((e: unknown) => logger.error('upright copy cleanup: blob delete failed', e, { clientId: ctx.clientId, blobKey }));
    logger.error('the upright copy could not be stored — the file stays as received', err, { clientId: ctx.clientId, fileId: file.id });
    await record(false, 'store_failed');
    return body;
  }
  if (!changed) {
    // Another run turned this file first: its copy is the live one (the same
    // key), so nothing is deleted and no second step is written.
    logger.warn('the file was already turned by another run — keeping its copy', { clientId: ctx.clientId, fileId: file.id });
    return body;
  }
  await record(true, null);
  logger.info('scanned pages turned upright', { clientId: ctx.clientId, fileId: file.id, pageCount, turned: turns.length });
  return upright;
}
