import { profileOrCapital } from '../shared/collectorProfile.js';
import { createHash } from 'node:crypto';
import * as clientDocuments from '../../db/queries/clientDocuments.js';
import * as clients from '../../db/queries/clients.js';
import * as clientFiles from '../../db/queries/clientFiles.js';
import * as llmUsage from '../../db/queries/llmUsage.js';
import { analyzeFile, isAnalyzable } from './analyzeFile.js';
import { classifierCandidates } from './analyzeFileRules.js';
import { cutPdf, readPdfFacts, readPdfPageCount, type PageRange } from './pdfPages.js';
import { splitFile } from './splitFile.js';
import { readPageOrientation } from './pageOrientation.js';
import { uprightOrKeepAsReceivedWith } from './uprightFileCore.js';
import { uprightPdf } from './uprightPdf.js';
import { childLabel } from './splitChildNames.js';
import { capitalClientTaxYear } from '../shared/taxYear.js';
import { recordAudit, recordAuditInOrder } from '../../audit/audit.js';
import { toModelFile, type ModelFile } from '../shared/modelFile.js';
import { runInjectionScreen } from '../shared/injectionScreen.js';
import { holdClientForOutage, isProviderHeld } from '../../orchestration/outageHold.js';
import type { ProviderHeldError } from '../../llm/providerOutage.js';
import { sanitizeInline, sanitizeUntrusted } from '../shared/promptSafety.js';
import { deleteBlob, downloadBlob, uploadBlob } from '../../storage/blob.js';
import { logger } from '../../util/logger.js';
import type { AgentContext } from '../types.js';
import type { ClientDocumentRow, ClientFileRow, InjectionBlock } from '../../db/types.js';
import type { Readable } from 'node:stream';

const PDF_CONTENT_TYPE = 'application/pdf';

/**
 * Refreshes the client's drafting stamp before each slow model call of the
 * analysis. The file is analyzed inside the inbound webhook, before the turn's
 * re-plan job exists to keep the stamp fresh (replanWorker does that only
 * while it waits), and a split file with many children takes longer than the
 * workspace's stale limit — without this the accountant sees "drafting stuck"
 * while the agent is still working (openspec `inbound-turn`: the client shows
 * drafting from the first webhook until the planner run ends). Same guard as
 * the webhook's own stamp: a paused or finished client is not drafting.
 */
async function keepProcessing(ctx: AgentContext): Promise<void> {
  if (ctx.client.paused || ctx.client.goal_status !== 'pending') return;
  await clients.markProcessingStarted(ctx.client.id).catch((err) => {
    logger.warn('could not refresh the processing stamp during file analysis', { clientId: ctx.client.id, err: String(err) });
  });
}

function isPdf(contentType: string): boolean {
  return (contentType.toLowerCase().split(';')[0] ?? '').trim() === PDF_CONTENT_TYPE;
}

/**
 * Reads the file's actual contents with Gemini and stores the verdict on the
 * row, so the decision loop judges receipt from content rather than filename.
 * Failures only mark the row 'failed' — the file itself is already stored and
 * the decision prompt treats missing analysis as "judge from context".
 *
 * A scanned PDF (a PDF that holds no font, so no text) first goes through the page_orientation
 * stage: pages that are on their side or upside down are turned upright, and
 * the upright copy is the file every later step reads (openspec
 * `upright-scanned-pages`).
 *
 * A PDF with two or more pages then goes through the file_splitting stage: a
 * file that holds several documents is cut into one child file per document
 * and every child is classified on its own (openspec `file-splitting`).
 */
export async function analyzeInboundFile(ctx: AgentContext, file: ClientFileRow, body: Buffer): Promise<void> {
  if (await skipUnsupportedFile(ctx, file, body)) return;
  const model = await renderForModel(ctx, file, body);
  if (model === null) return;
  // The three injection layers BEFORE classification. A hit quarantines the
  // file — never classified, never evidence, never linked. A held provider
  // (openspec `llm-provider-outage`) is no verdict: the file waits.
  await keepProcessing(ctx);
  let block: InjectionBlock | null;
  try {
    block = await screenFileForAttackText(ctx, file, model);
  } catch (err) {
    if (!isProviderHeld(err)) throw err;
    await holdFile(ctx, file, err);
    return;
  }
  if (block) {
    await quarantineFile(ctx, file, block);
    return;
  }
  // From here on the analysis reads the pages upright: the split, the cut and
  // the classification get the bytes this step hands back.
  let bytes: Buffer;
  try {
    bytes = await uprightOrKeepAsReceived(ctx, file, body);
  } catch (err) {
    if (!isProviderHeld(err)) throw err;
    await holdFile(ctx, file, err);
    return;
  }
  const readable = bytes === body ? model : await renderForModel(ctx, file, bytes);
  if (readable === null) return;
  let children: ClientFileRow[] | null;
  try {
    children = await splitOrKeepWhole(ctx, file, bytes);
  } catch (err) {
    if (!isProviderHeld(err)) throw err;
    await holdFile(ctx, file, err);
    return;
  }
  if (children === null) {
    await keepProcessing(ctx);
    try {
      await classifyAndStore(ctx, file, readable);
    } catch (err) {
      if (!isProviderHeld(err)) throw err;
      await holdFile(ctx, file, err);
    }
    return;
  }
  await classifyChildren(ctx, file, children);
}

/**
 * The analysis stopped on a provider hold: the file stays pending, marked
 * held (not quarantined, not failed, no injection audit row), and the client
 * is marked held so the turn waits for the recovery, which re-runs the
 * analysis from the stored bytes.
 */
async function holdFile(ctx: AgentContext, file: ClientFileRow, err: ProviderHeldError): Promise<void> {
  await clientFiles.markOutageHeld(file.id);
  await holdClientForOutage(ctx.client, err, { what: 'file', targetType: 'document_file', targetId: file.id });
}

/**
 * What the model reads for this file (openspec `spreadsheet-files`): a PDF or
 * image as it is, a spreadsheet as the text code renders from it. A
 * spreadsheet code cannot open is marked 'failed' (the planner sees "analysis
 * failed") and gets no model call. Returns null when the analysis stops here.
 */
async function renderForModel(ctx: AgentContext, file: ClientFileRow, body: Buffer): Promise<ModelFile | null> {
  try {
    return await toModelFile({ bytes: body, contentType: file.content_type });
  } catch (err) {
    await clientFiles.setAnalysis(file.id, 'failed', null);
    logger.warn('attachment could not be rendered for the model, marked failed', {
      clientId: ctx.client.id,
      fileId: file.id,
      contentType: file.content_type,
      err: String(err),
    });
    return null;
  }
}

/** A file of an unsupported type or size is marked 'unsupported' and never read. Returns true when the analysis stops here. */
async function skipUnsupportedFile(ctx: AgentContext, file: ClientFileRow, body: Buffer): Promise<boolean> {
  if (isAnalyzable(file.content_type, body.length)) return false;
  await clientFiles.setAnalysis(file.id, 'unsupported', null);
  logger.info('attachment not analyzable, skipping content analysis', {
    clientId: ctx.client.id,
    fileId: file.id,
    contentType: file.content_type,
    size: body.length,
  });
  return true;
}

/**
 * Stages page_orientation + validate_page_orientation, then the turn of the
 * pages: a scanned PDF (no font in the file, so no text layer) whose pages are on their side or upside
 * down gets an upright copy, which becomes the file the system uses; the file
 * as it was received is kept in storage. Returns the bytes the analysis goes
 * on with: the upright bytes after a turn, else `body` itself. Any trouble
 * means "as received"; only a held provider is thrown (the caller holds the
 * file). The production wiring of uprightOrKeepAsReceivedWith
 * (uprightFileCore.ts).
 */
async function uprightOrKeepAsReceived(ctx: AgentContext, file: ClientFileRow, body: Buffer): Promise<Buffer> {
  const userId = ctx.client.user_id;
  return uprightOrKeepAsReceivedWith(
    { clientId: ctx.client.id, clientName: ctx.client.name, agentInstanceId: ctx.client.agent_instance_id, userId },
    file,
    body,
    {
      readPdfFacts,
      readPageOrientation,
      addUsage: async (servedModel, usage) => {
        if (userId) await llmUsage.add(userId, ctx.client.agent_instance_id, servedModel, usage);
      },
      uprightPdf,
      uploadBlob,
      deleteBlob,
      setUprightCopy: clientFiles.setUprightCopy,
      recordAudit: recordAuditInOrder,
      isProviderHeld,
      keepProcessing: () => keepProcessing(ctx),
    },
  );
}

/**
 * A multi-document PDF is cut into children and each child is classified on
 * its own; the parent is then never classified. Any trouble in the split
 * step means "no split": the whole file is classified exactly as before.
 */
async function splitOrKeepWhole(ctx: AgentContext, file: ClientFileRow, body: Buffer): Promise<ClientFileRow[] | null> {
  try {
    await keepProcessing(ctx);
    return await splitIntoChildren(ctx, file, body);
  } catch (err) {
    // A held provider is not "no split": the whole analysis waits (the caller holds the file).
    if (isProviderHeld(err)) throw err;
    logger.error('file splitting failed — classifying the whole file', err, { clientId: ctx.client.id, fileId: file.id });
    return null;
  }
}

/**
 * Each child is classified on its own. Children skip the injection layers:
 * every page of the parent already passed them. The classifier's own
 * suspected/illegible flags still apply. A child that cannot be read is
 * marked 'failed' and the others still run.
 */
async function classifyChildren(ctx: AgentContext, parent: ClientFileRow, children: readonly ClientFileRow[]): Promise<void> {
  for (const child of children) {
    if (child.analysis_status !== 'pending') continue; // a re-run: already classified
    try {
      await keepProcessing(ctx);
      await classifyAndStore(ctx, child, await toModelFile({ bytes: await readBlob(child.blob_key), contentType: child.content_type }));
    } catch (err) {
      if (isProviderHeld(err)) {
        // The child waits with its parent: the recovery re-runs the parent, which classifies the pending children.
        await holdFile(ctx, parent, err);
        return;
      }
      await clientFiles.setAnalysis(child.id, 'failed', null).catch(() => {});
      logger.error('split child could not be read for content analysis', err, { clientId: ctx.client.id, fileId: child.id, parentFileId: parent.id });
    }
  }
}

/**
 * The injection screen over the file: the regex over the filename and the
 * text code can read (a PDF's text layer, a spreadsheet's rendering), then the
 * multimodal LLM screen over what the model is given for the file, then the
 * code check of its proof (runInjectionScreen). Fails closed: a screen
 * failure blocks like a hit.
 */
async function screenFileForAttackText(ctx: AgentContext, file: ClientFileRow, model: ModelFile): Promise<InjectionBlock | null> {
  const textLayer = sanitizeUntrusted(model.text, 20_000);
  return runInjectionScreen(
    { file: { bytes: model.bytes, contentType: model.contentType, filename: file.filename, text: textLayer } },
    { userId: ctx.client.user_id, agentInstanceId: ctx.client.agent_instance_id, clientId: ctx.client.id, source: 'inbound_file', targetId: file.id },
    { failureMessage: 'file injection screen failed — quarantining the file (fail closed)', logContext: { fileId: file.id } },
  );
}

/**
 * The file is quarantined: marked blocked on its row, and one audit row (the
 * sibling agent's name for it) says every state change of this cycle is
 * suppressed. Targets the file so the trail links it to the quarantined row.
 */
async function quarantineFile(ctx: AgentContext, file: ClientFileRow, block: InjectionBlock): Promise<void> {
  await clientFiles.setBlocked(file.id, block);
  recordAudit({
    actorType: 'agent',
    action: 'injection.cycle_suppressed',
    agentInstanceId: ctx.client.agent_instance_id,
    clientId: ctx.client.id,
    targetType: 'document_file',
    targetId: file.id,
    severity: 'critical',
    suspectedInjection: true,
    detail: {
      clientName: ctx.client.name,
      source: 'inbound_file_screen',
      fileId: file.id,
      filename: file.filename,
      contentType: file.content_type,
      ...block,
    },
  });
  logger.warn('attachment quarantined by the injection screen', { clientId: ctx.client.id, fileId: file.id, detector: block.detector, kind: block.kind });
}

async function readBlob(blobKey: string): Promise<Buffer> {
  const stream: Readable = (await downloadBlob(blobKey)).stream;
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

/**
 * Stages file_splitting + validate_file_split. Returns the child rows when the
 * file was cut into two or more documents (the parent is then marked 'split'),
 * or null when the step does not apply or nothing was cut: not a PDF, one page,
 * a PDF the library cannot open, a rejected answer, or a single document.
 * Throws on a model/storage error — the caller falls back to the whole file.
 */
async function splitIntoChildren(ctx: AgentContext, file: ClientFileRow, body: Buffer): Promise<ClientFileRow[] | null> {
  const clientId = ctx.client.id;
  if (!isPdf(file.content_type)) return null;
  // A child is never split again.
  if (file.parent_file_id !== null) return null;
  // Already cut on an earlier run: reuse those children instead of asking the
  // model again (a second answer could propose other ranges).
  if (file.analysis_status === 'split') return clientFiles.listChildren(file.id);
  let pageCount: number;
  try {
    pageCount = await readPdfPageCount(body);
  } catch (err) {
    logger.warn('pdf page count unreadable (encrypted or damaged) — skipping the split step', { clientId, fileId: file.id, err: String(err) });
    return null;
  }
  if (pageCount < 2) return null;

  const { raw, gate, usage, model } = await splitFile(body, file.filename, pageCount, {
    log: {
      userId: ctx.client.user_id,
      agentInstanceId: ctx.client.agent_instance_id,
      clientId,
      clientFileId: file.id,
      purpose: 'file_splitting',
    },
  });
  if (ctx.client.user_id) {
    await llmUsage.add(ctx.client.user_id, ctx.client.agent_instance_id, model, usage);
  }
  recordFileSplitGate(ctx, file, raw, gate, pageCount);
  if (!gate.result || gate.ranges.length < 2) return null;
  return cutIntoChildren(ctx, file, body, gate.ranges, pageCount);
}

/**
 * Step validate_file_split: the code check of the proposed page ranges
 * (validateFileSplit, pure), written as one step row. result true with one
 * document = accepted, nothing to cut.
 */
function recordFileSplitGate(
  ctx: AgentContext,
  file: ClientFileRow,
  raw: Awaited<ReturnType<typeof splitFile>>['raw'],
  gate: Awaited<ReturnType<typeof splitFile>>['gate'],
  pageCount: number,
): void {
  recordAudit({
    actorType: 'system',
    action: 'validate_file_split',
    agentInstanceId: ctx.client.agent_instance_id,
    clientId: ctx.client.id,
    targetType: 'document_file',
    targetId: file.id,
    severity: gate.result ? 'info' : 'warning',
    detail: {
      clientName: ctx.client.name,
      filename: file.filename,
      result: gate.result,
      reason: gate.reason,
      pageCount,
      documentCount: raw.documents.length,
      ranges: gate.proposed.map((r) => `${r.from}-${r.to}`),
      // Audit-only free text from attacker-controlled bytes: sanitized, capped, a bounded list.
      kinds: raw.documents.slice(0, 25).map((d) => sanitizeInline(d.kind, 80)),
      cut: gate.result && gate.ranges.length >= 2,
      checks: gate.checks,
    },
  });
}

/**
 * Cuts the PDF at the accepted ranges and stores one child row per part; the
 * parent is then marked 'split'. A half-stored split must not leave stray
 * children next to a parent that is about to be classified whole: on any
 * failure the children are removed and the error rethrown.
 */
async function cutIntoChildren(ctx: AgentContext, file: ClientFileRow, body: Buffer, ranges: PageRange[], pageCount: number): Promise<ClientFileRow[]> {
  const clientId = ctx.client.id;
  const parts = await cutPdf(body, ranges);
  try {
    for (const [index, range] of ranges.entries()) {
      await storeChild(file, range, parts[index]!);
    }
  } catch (err) {
    const removed = await clientFiles.deleteChildren(file.id).catch(() => []);
    for (const blobKey of removed) {
      deleteBlob(blobKey).catch((e) => logger.error('split cleanup: blob delete failed', e, { clientId, blobKey }));
    }
    throw err;
  }
  await clientFiles.setSplit(file.id);
  const children = await clientFiles.listChildren(file.id);
  logger.info('multi-document pdf split into child files', {
    clientId,
    fileId: file.id,
    pageCount,
    children: children.map((c) => ({ id: c.id, from: c.page_from, to: c.page_to })),
  });
  return children;
}

/** Stores one cut-out document as an ordinary file row of the same client and message. Idempotent on the derived attachment id. */
async function storeChild(parent: ClientFileRow, range: PageRange, bytes: Buffer): Promise<void> {
  const pages = `p${range.from}-${range.to}`;
  const baseName = parent.filename.replace(/\.pdf$/i, '');
  const filename = `${baseName}-${pages}.pdf`;
  const blobKey = `clients/${parent.client_id}/${parent.provider_attachment_id}/split/${pages}.pdf`;
  await uploadBlob(blobKey, bytes, PDF_CONTENT_TYPE);
  await clientFiles.insertIfNew({
    clientId: parent.client_id,
    messageId: parent.message_id,
    providerAttachmentId: `${parent.provider_attachment_id}#${pages}`,
    blobKey,
    filename,
    contentType: PDF_CONTENT_TYPE,
    sizeBytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    parentFileId: parent.id,
    pageFrom: range.from,
    pageTo: range.to,
  });
}

/** Stage file_classification + validate_classification for one file: one file, one verdict, stored on its row. */
async function classifyAndStore(ctx: AgentContext, file: ClientFileRow, model: ModelFile): Promise<void> {
  const clientId = ctx.client.id;
  try {
    // Only items already agreed with the client are match candidates (openspec
    // `unlisted-files`): a file never settles an open question on its own.
    const requiredDocuments = classifierCandidates(await clientDocuments.listForClient(clientId));
    // The client carries its own declaration year (the instance has none) —
    // frame the classifier around it, like plan.ts and verifyDocument.ts do.
    const taxYear = capitalClientTaxYear(ctx.client, new Date());
    const { analysis, gate, usage, model: servedModel } = await analyzeFile(model.bytes, model.contentType, file.filename, requiredDocuments, taxYear, {
      profile: profileOrCapital(ctx.instance?.agent_type),
      log: {
        userId: ctx.client.user_id,
        agentInstanceId: ctx.client.agent_instance_id,
        clientId,
        clientFileId: file.id,
        purpose: 'file_classification',
      },
    });
    recordClassificationGate(ctx, file, analysis, gate, requiredDocuments);
    await clientFiles.setAnalysis(file.id, 'done', analysis);
    if (file.parent_file_id !== null) await labelChild(file, analysis, gate, requiredDocuments);
    if (ctx.client.user_id) {
      await llmUsage.add(ctx.client.user_id, ctx.client.agent_instance_id, servedModel, usage);
    }
    logger.info('attachment content analyzed', {
      clientId,
      fileId: file.id,
      documentKind: analysis.document_kind,
      matchedDocumentId: analysis.matched_document_id,
      confidence: analysis.confidence,
    });
  } catch (err) {
    // A held provider: the file is not failed, it waits (the caller holds it).
    if (isProviderHeld(err)) throw err;
    await clientFiles.setAnalysis(file.id, 'failed', null).catch(() => {});
    if (file.parent_file_id !== null) await clientFiles.setLabel(file.id, null).catch(() => {});
    logger.error('attachment content analysis failed', err, { clientId, fileId: file.id });
  }
}

type ClassificationResult = Awaited<ReturnType<typeof analyzeFile>>;

/**
 * Step validate_classification: the code check of the model's proposal
 * (validateClassification, pure), written as one step row. result false = an
 * id the model was not shown (or of another type) was dropped; quarantine
 * (suspected / illegible) is reported alongside.
 */
function recordClassificationGate(
  ctx: AgentContext,
  file: ClientFileRow,
  analysis: ClassificationResult['analysis'],
  gate: ClassificationResult['gate'],
  requiredDocuments: readonly ClientDocumentRow[],
): void {
  recordAudit({
    actorType: 'system',
    action: 'validate_classification',
    agentInstanceId: ctx.client.agent_instance_id,
    clientId: ctx.client.id,
    targetType: 'document_file',
    targetId: file.id,
    severity: gate.quarantined && analysis.injection_suspected ? 'critical' : gate.result ? 'info' : 'warning',
    suspectedInjection: analysis.injection_suspected === true,
    detail: {
      clientName: ctx.client.name,
      filename: file.filename,
      result: gate.result,
      reason: gate.reason,
      rejectedId: gate.rejectedId,
      matched: analysis.matched_document_id,
      type: analysis.document_type ?? null,
      kind: analysis.document_kind,
      confidence: analysis.confidence,
      legible: analysis.legible,
      quarantined: gate.quarantined,
      quarantineReason: gate.quarantineReason,
      candidates: requiredDocuments.map((d) => d.id),
      checks: gate.checks,
    },
  });
}

/**
 * A child cut out of a multi-document PDF is shown under the name of the
 * list document it matched; with no match (the gate has already cleared a
 * dropped one), under its document type and the company on it. Our own
 * words either way. A quarantined child keeps its page-range name.
 */
async function labelChild(
  file: ClientFileRow,
  analysis: ClassificationResult['analysis'],
  gate: ClassificationResult['gate'],
  requiredDocuments: readonly ClientDocumentRow[],
): Promise<void> {
  const matched = requiredDocuments.find((d) => d.id === analysis.matched_document_id);
  await clientFiles.setLabel(
    file.id,
    childLabel({
      matchedDocumentName: matched?.name,
      matchedDocumentTypeKey: matched?.type_key,
      documentType: analysis.document_type,
      documentPaper: analysis.document_paper,
      issuerName: analysis.issuer_name,
      employerName: analysis.employer_name,
      quarantined: gate.quarantined,
    }),
  );
}
