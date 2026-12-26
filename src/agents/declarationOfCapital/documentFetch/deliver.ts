import { profileOfClient } from '../../shared/clientWork.js';
import { isCollectorType } from '../../collectorTypes.js';
import { createHash } from 'node:crypto';
import * as agentInstances from '../../../db/queries/agentInstances.js';
import * as clientDocuments from '../../../db/queries/clientDocuments.js';
import * as clientFiles from '../../../db/queries/clientFiles.js';
import * as messages from '../../../db/queries/messages.js';
import * as documentFetchSessions from '../../../db/queries/documentFetchSessions.js';
import * as users from '../../../db/queries/users.js';
import * as waSenders from '../../../db/queries/waSenders.js';
import { withClientLock } from '../../../db/withClientLock.js';
import { recordAudit } from '../../../audit/audit.js';
import { publishClientUpdated } from '../../../events/clientEvents.js';
import { removeFutureMessage } from '../../../orchestration/removeFutureMessage.js';
import { setFutureMessage } from '../../../orchestration/setFutureMessage.js';
import { formatFrom, resolveSenderMailbox } from '../../instanceEmail.js';
import { sendEmail } from '../../../resend/send.js';
import { deleteBlob, uploadBlob } from '../../../storage/blob.js';
import { isSyntheticWaEmail } from '../../../util/syntheticEmail.js';
import { sendWhatsAppTextAndRecord } from '../../../twilio/sendAndRecord.js';
import { logger } from '../../../util/logger.js';
import { pdfPageTexts, pdfText } from '../../shared/pdfText.js';
import type { AgentInstanceRow, ClientRow, ClientFileRow } from '../../../db/types.js';
import { verifyBatchAndReplan } from '../../declarationOfCapital/verifyDocument.js';
import type { VerificationTarget } from '../../declarationOfCapital/verifyBatchRules.js';
import { cutPdfPages } from '../pdfPages.js';
import { isOneRun, pageRunsText } from '../pageRuns.js';
import { DECLARATION_OF_CAPITAL } from '../agentType.js';
import { isLeftOut, productReadDetail, resolveFetchedKinds, type FetchedProductReader } from './fetchedKinds.js';
import { fetchedProductReader } from './fetchedProductReader.js';
import {
  fetchedTargetRow,
  fundPartTargetRow,
  modelNamedFundRow,
  pensionFundTargetRow,
  planFetchedRows,
  planFundPartRows,
  readNamedRow,
} from './fetchedRows.js';
import { filesFilteredDetail, keepCapitalDeclarationFiles } from './keepCapitalDeclarationFiles.js';
import { pensionFundOfText } from './pensionFundOfText.js';
import {
  cutFetchedByFund,
  fileSplitDetail,
  fileSplitIsWarning,
  FUND_READ_MAX_PAGES,
  readFetchedFunds,
  readUntitledByModel,
  type FundDelivery,
  type FundFileRead,
} from './fundParts.js';
import { getProviderSpec, MANAGERS_INSURANCE_KIND, OTHER_KIND, specForProfile, typeOwnsFetched } from './providers.js';
import {
  failedSearchesOf,
  NO_DOCUMENTS_ERROR_PREFIX,
  NoDocumentsOnSiteError,
  sanitizeFilename,
  siteListsDetail,
  siteListsOf,
  type FetchedDocument,
} from './types.js';
import type { DocumentFetchSessionRow } from '../../../db/queries/documentFetchSessions.js';

/**
 * The successfully downloaded documents land here: store them on the platform
 * (blobs + client_files + mark the checklist item collected) and email the
 * client a copy, then re-plan so the normal collection loop continues (and
 * derives goal-complete if this was the last document). A fetch may yield
 * several documents (e.g. one Form 106 per employer plus the salary summary) —
 * all of them satisfy the single checklist item, each stored as its own file
 * with a label the provider spec derives (e.g. the employer name exactly as
 * the site spells it). All client-facing wording comes from the session
 * provider's spec (providers.ts).
 *
 * The copies deliberately go by EMAIL, not WhatsApp media: WhatsApp identity
 * is possession of a phone number (recyclable, stealable), so the documents
 * ride the independent email channel while only the confirmation text goes
 * to the WhatsApp conversation the fetch ran in.
 *
 * Not every downloaded file is delivered (openspec `document-fetch`): a site
 * that keeps only capital declaration files drops every file without the words
 * "אישור מס להצהרת הון" first (`keepCapitalDeclarationFiles`), and the product
 * read then leaves out a file that is no document of the list (`isLeftOut`).
 * Such a file is never stored. When no file remains, the delivery ends with
 * the "no documents on the site" outcome (NoDocumentsOnSiteError).
 */
export async function deliver(session: DocumentFetchSessionRow, client: ClientRow, downloaded: FetchedDocument[]): Promise<void> {
  if (downloaded.length === 0) throw new Error(`document fetch: nothing to deliver for session ${session.id}`);
  const sender = client.agent_instance_id ? await waSenders.getByInstanceId(client.agent_instance_id) : null;
  if (!sender || !client.wa_phone) {
    throw new Error('cannot deliver tax documents: client is not WhatsApp-reachable');
  }
  const mailbox = await resolveSenderMailbox(client.agent_instance_id, client.user_id);
  // Synthetic wa-*@wa.invalid placeholders (WhatsApp-only clients) are not real addresses.
  const canEmail = Boolean(mailbox && client.email_address && !isSyntheticWaEmail(client.email_address));
  if (!canEmail) {
    logger.warn('document fetch: client not emailable, documents stored on platform only', {
      clientId: client.id,
      sessionId: session.id,
      hasMailbox: Boolean(mailbox),
      hasEmail: Boolean(client.email_address),
    });
  }

  const clientDocs = await clientDocuments.listForClient(client.id);
  const profile = await profileOfClient(client);
  // Managers insurance is a product of the download only for a client whose
  // own list has that type (openspec `document-fetch`): for any other agent
  // type the provider is described without it.
  const spec = specForProfile(getProviderSpec(session.provider), profile);

  /** The text of a downloaded file, read once: the filter, the product read and the fund read all ask for it. */
  const texts = new Map<Buffer, Promise<string>>();
  const textOf = (doc: FetchedDocument): Promise<string> => {
    let text = texts.get(doc.buffer);
    if (!text) {
      text = pdfText(doc.buffer);
      // Each reader handles a failed read itself; this keeps a read nobody awaits from being reported as unhandled.
      text.catch(() => undefined);
      texts.set(doc.buffer, text);
    }
    return text;
  };

  // The searches of the download that failed after earlier searches delivered
  // files (openspec `migdal-fetch`): the files are delivered, and the failed
  // searches are written on the delivery step below.
  const failedSearches = failedSearchesOf(downloaded);
  if (failedSearches.length > 0) {
    logger.warn('document fetch: some searches of the download failed, delivering the files of the others', {
      clientId: client.id,
      sessionId: session.id,
      failedSearches,
    });
  }

  // The lists of choices the runner read on the reports page, with every
  // option (openspec `document-fetch`, "the lists a site showed stay in the
  // trace"). They are written once, on the first step this delivery writes
  // about the downloaded files: the filter step when the site filters (that
  // step is written also when no file is kept), else the delivery step.
  const siteLists = siteListsDetail(siteListsOf(downloaded));
  let siteListsWritten = false;

  // A site that keeps only capital declaration files (openspec `document-fetch`):
  // code reads the text of every downloaded file first, and a file without the
  // words "אישור מס להצהרת הון" leaves the delivery here — before any model
  // reads it and before anything is stored. The words name the certificate of
  // the capital declaration, so the rule runs for a client of that agent only.
  let fetched = downloaded;
  if (spec.keepsOnlyCapitalDeclarationFiles && profile.agentType === DECLARATION_OF_CAPITAL) {
    const filtered = await keepCapitalDeclarationFiles(downloaded, textOf);
    recordAudit({
      actorType: 'system',
      action: 'document_fetch.files_filtered',
      agentInstanceId: client.agent_instance_id,
      clientId: client.id,
      targetType: 'document_fetch_session',
      targetId: session.id,
      detail: { ...filesFilteredDetail(spec.id, client.name, filtered.decisions), ...siteLists },
    });
    siteListsWritten = true;
    logger.info('document fetch: downloaded files filtered by the capital declaration certificate', {
      clientId: client.id,
      sessionId: session.id,
      kept: filtered.kept.length,
      dropped: downloaded.length - filtered.kept.length,
    });
    if (filtered.kept.length === 0) {
      throw new NoDocumentsOnSiteError(
        `${NO_DOCUMENTS_ERROR_PREFIX}: none of the ${downloaded.length} downloaded files holds the capital declaration certificate`,
      );
    }
    fetched = filtered.kept;
  }

  // The product read (openspec `harel-provident-fund-kind`,
  // `phoenix-provident-fund-kind`): a site group that holds two products (the
  // גמל והשתלמות group of Harel and of Phoenix) does not say which one a file
  // is, so the product of each of its accounts is read from the files and the
  // kinds corrected here — before any list item is chosen and before the
  // confirmation names the products. Code reads first, from the text of the
  // file; a model call reads only what code could not decide. A read that
  // fails keeps the runner's kind. A file whose place on the site says nothing
  // (the kind `other`) is decided the same way, and is left out when the read
  // names no product of the provider (openspec `document-fetch`).
  const productRead = await resolveFetchedKinds(
    spec,
    fetched,
    fetchedProductReader(client, session.tax_year, clientDocs, profile),
    profile.fetchTypeKey,
    textOf,
  );
  // The files the read left out are in the trace step only: they are not
  // stored, not attached, and not counted in the texts.
  const readDocs = productRead.docs.filter((doc) => !isLeftOut(doc));
  // The fund parts (openspec `altshuler-file-split-by-fund`): a site that gives
  // one file for several funds (Altshuler Shaham) cannot say which funds a file
  // holds, so each file is read page by page from its printed titles, and a
  // file of several fund products is cut into one part per product — before any
  // list item is chosen and before the confirmation names the products. `docs`
  // are then the parts; the email still attaches `fetched`, the files as the
  // site gave them.
  const fundSpec = spec.fundPartsFromFile ?? null;
  const fund = fundSpec
    ? await readFundDelivery(fetched, fetchedProductReader(client, session.tax_year, clientDocs, profile))
    : null;
  const docs = fund ? fund.parts : readDocs;
  // Which of the client's two pension funds a pension file is (openspec
  // `document-fetch`): read from the file, for a site that gives one file per
  // fund, and only when the list holds two pension items of the site to choose
  // between.
  if (!fundSpec) {
    for (const doc of docs) {
      const type = spec.documents.find((t) => typeOwnsFetched(t, doc));
      if (!type || type.catalogTypeKey !== 'pension_provident') continue;
      if (clientDocs.filter((row) => row.status !== 'retired' && row.status !== 'not_required' && type.matchesRequiredDocument(row)).length < 2) continue;
      doc.pensionFund = await textOf(doc).then(pensionFundOfText, () => null);
    }
  }
  const single = docs.length === 1;

  // A provider that takes everything it finds (openspec `phoenix-fetch`) may
  // have fetched a kind the list lacks: those get their own row below, and the
  // confirmation tells the client after the fact — so the plan comes first.
  const rowPlans = fundSpec ? [] : planFetchedRows(spec, docs, clientDocs, session.tax_year, profile.fetchTypeKey);
  // The same for fund parts, per product: a fund the site holds and the list
  // lacks gets its own item (openspec `altshuler-fetch`).
  const fundPlans = fundSpec
    ? planFundPartRows(spec, docs, clientDocs, session.tax_year, fundSpec.itemProduct, profile.fetchTypeKey)
    : [];
  const plannedDocIndexes = new Set([
    ...rowPlans.flatMap((p) => p.docIndexes),
    ...fundPlans.flatMap((p) => p.instances.flatMap((i) => i.partIndexes)),
  ]);

  // Resolve which pending checklist item each fetched file satisfies. A session
  // may cover several document types (Altshuler pension + study fund); each file
  // is linked to the pending required document its type matches, so both get
  // marked collected independently. session.document_keys scopes which types are
  // in play; session.client_document_id is the legacy single-doc fallback.
  const activeKeys = session.document_keys ?? spec.documents.map((t) => t.key);
  /** The read of the downloaded file each fund part came from. */
  const fundFileOfPart = new Map<number, FundFileRead>();
  for (const fileRead of fund?.files ?? []) for (const i of fileRead.partIndexes) fundFileOfPart.set(i, fileRead);
  const liveDocs = clientDocs.filter((row) => row.status !== 'retired' && row.status !== 'not_required');
  const targetDocIdFor = (doc: FetchedDocument): string | null => {
    if (fundSpec) {
      // A part whose product code read goes to the item of its own product, or
      // to none: never to the session's fallback item, which may be another fund.
      if (doc.fundProduct) return fundPartTargetRow(doc, liveParts(), clientDocs, fundSpec.itemProduct)?.id ?? null;
      // A file code could not read: the item the model read named, else the
      // first live item the file's site tab stands for.
      const named = modelNamedFundRow(fundFileOfPart.get(docs.indexOf(doc))?.modelRead ?? null, clientDocs, fundSpec.itemProduct);
      const tabType = spec.documents.find((t) => t.key === doc.kind);
      const byTab = tabType ? fetchedTargetRow(tabType, doc, liveDocs) : null;
      // A file of a tab nobody has seen never falls back to the session's item, which is a fund of a known tab.
      return (named ?? byTab)?.id ?? (doc.kind === OTHER_KIND ? null : session.client_document_id);
    }
    // A kind the product read decided is a type of the provider also when the
    // session did not name its key (a session opened before the type existed).
    const type = spec.documents.find((t) => (activeKeys.includes(t.key) || Boolean(doc.productRead)) && typeOwnsFetched(t, doc));
    // The item the product read named comes first (two items of one kind at
    // the same site), then the item of the file's own pension fund (two pension
    // funds at the same site); otherwise the choice by kind, as for every other file.
    const match = type
      ? (readNamedRow(type, doc, clientDocs) ?? pensionFundTargetRow(type, doc, clientDocs) ?? fetchedTargetRow(type, doc, clientDocs))
      : null;
    // A managers insurance file never falls back to the session's item, which may be a pension fund.
    return match?.id ?? (doc.kind === MANAGERS_INSURANCE_KIND ? null : session.client_document_id);
  };

  // The trace step of the product read: every account whose files were read,
  // what was decided, and where the files go — the item chosen by the same
  // function that files them, the item this delivery creates, or "left out".
  const productReadStep = productReadDetail(spec.id, client.name, productRead.accounts, (account) => {
    if (fundSpec) return null;
    const doc = productRead.docs[account.docIndexes[0]!]!;
    const plan = rowPlans.find((p) => p.docIndexes.includes(docs.indexOf(doc)));
    if (plan) return { name: plan.name, created: true };
    const itemId = targetDocIdFor(doc);
    const item = itemId ? clientDocs.find((row) => row.id === itemId) : null;
    return item ? { name: item.name, created: false } : null;
  });
  if (productReadStep) {
    recordAudit({
      actorType: 'system',
      action: 'document_fetch.product_read',
      agentInstanceId: client.agent_instance_id,
      clientId: client.id,
      targetType: 'document_fetch_session',
      targetId: session.id,
      detail: productReadStep,
    });
  }
  if (docs.length === 0) {
    throw new NoDocumentsOnSiteError(
      `${NO_DOCUMENTS_ERROR_PREFIX}: none of the ${fetched.length} downloaded files is a document of the client's list`,
    );
  }

  // Confirmation text first, so a timeline row exists to hang the files off of
  // (the prompt transcript groups files by their message_id).
  const message = await sendWhatsAppTextAndRecord(client.id, {
    from: sender.phone_number,
    to: client.wa_phone,
    body: spec.delivery.waConfirmation(
      docs,
      canEmail,
      fundSpec ? fundPlans.flatMap((p) => p.instances.map((i) => i.product)) : rowPlans.map((p) => p.kind),
    ),
    reasoning: `document fetch delivered (session ${session.id}, ${docs.length} document${single ? '' : 's'})`,
    agentInstanceId: client.agent_instance_id,
  });

  const collectedDocIds = new Set<string>();
  /** Document → every file fetched for it, in fetch order: the verification pipeline checks them until one passes. */
  const verifyPairs = new Map<string, string[]>();
  /** Set when the fetched documents go through the verification pipeline, which ends with its own planner run. */
  let verification: { instance: AgentInstanceRow; targets: VerificationTarget[] } | null = null;
  const addVerifyFile =(documentId: string, fileId: string): void => {
    verifyPairs.set(documentId, [...(verifyPairs.get(documentId) ?? []), fileId]);
  };

  /** The file row of each document of the delivery, by its place in `docs`. */
  const files: ClientFileRow[] = [];
  /** The files as the site gave them, with their rows: what the email attaches. A cut file is here once, as its original. */
  const originals: { doc: FetchedDocument; file: ClientFileRow }[] = [];
  /** Parts that left the delivery because the cut of their file could not be stored. */
  const dropped = new Set<number>();
  const sessionKey = `documentfetch-${session.id}`;
  const usedNames = new Set<string>();
  /** The filename originates on the external site — never let it shape the key path, and keep names unique within the session's blob directory. */
  const blobKeyFor = (filename: string, n: number): string => {
    let safeName = sanitizeFilename(filename);
    if (usedNames.has(safeName)) safeName = `${n + 1}_${safeName}`;
    usedNames.add(safeName);
    return `clients/${client.id}/${sessionKey}/${safeName}`;
  };
  if (fund) {
    // One row per file of the site; a file of several funds also gets one child
    // row per fund, and stays itself unlinked with the status "split".
    for (const fileRead of fund.files) {
      const original = fetched[fileRead.fileIndex]!;
      const partIndexes = [...fileRead.partIndexes];
      const isCut = fileRead.outcome === 'cut';
      // The original of a cut file is labelled with every product it holds.
      const whole: FetchedDocument = isCut
        ? { ...original, fundProducts: partIndexes.flatMap((i) => docs[i]!.fundProduct ?? []) }
        : docs[partIndexes[0]!]!;
      const row = await storeFetchedFile(client.id, message.id, session.id, whole, {
        providerAttachmentId: fetched.length === 1 ? sessionKey : `${sessionKey}-${fileRead.fileIndex + 1}`,
        blobKey: blobKeyFor(original.filename, fileRead.fileIndex),
        label: spec.delivery.fileLabel(whole, session.tax_year),
        analysisStatus: isCut ? 'split' : 'not_needed',
      });
      originals.push({ doc: original, file: row });
      if (!isCut) {
        files[partIndexes[0]!] = row;
        continue;
      }
      const stored = await storeFundParts(
        row,
        partIndexes.map((i) => docs[i]!),
        (part) => spec.delivery.fileLabel(part, session.tax_year),
      );
      if (stored) {
        for (const [n, i] of partIndexes.entries()) files[i] = stored[n]!;
        continue;
      }
      // The parts could not be stored: none stays, and the file is delivered
      // whole, by the site tab it came from (openspec `document-fetch`).
      const [first, ...rest] = partIndexes;
      docs[first!] = { ...original };
      files[first!] = { ...row, analysis_status: 'not_needed' };
      for (const i of rest) dropped.add(i);
      for (const i of partIndexes) plannedDocIndexes.delete(i);
      fileRead.partIndexes = [first!];
      fileRead.outcome = 'cut_failed';
    }
  } else {
    for (const [i, doc] of docs.entries()) {
      const file = await storeFetchedFile(client.id, message.id, session.id, doc, {
        // Pre-multi-download sessions used the bare `documentfetch-<session>` id; the
        // `-<n>` suffix keeps each employer's form its own idempotency key.
        providerAttachmentId: single ? sessionKey : `${sessionKey}-${i + 1}`,
        blobKey: blobKeyFor(doc.filename, i),
        label: spec.delivery.fileLabel(doc, session.tax_year),
        // The platform fetched this file and links it below; the inbound content
        // analyzer (which matches a client-sent file to a document) never runs on it.
        analysisStatus: 'not_needed',
      });
      files[i] = file;
      originals.push({ doc, file });
    }
  }
  /** The parts still in the delivery: the near-product rule of `fundPartTargetRow` reads them. */
  const liveParts = (): FetchedDocument[] => docs.filter((_, i) => !dropped.has(i));
  /** The list item each document of the delivery was attached to, for the `document_fetch.file_split` step. */
  const itemOfDoc = new Map<FetchedDocument, { name: string; created: boolean }>();

  for (const [i, doc] of docs.entries()) {
    // A file of a kind that gets its own row is linked after that row exists.
    if (dropped.has(i) || plannedDocIndexes.has(i)) continue;
    const targetDocId = targetDocIdFor(doc);
    if (targetDocId) {
      await clientFiles.linkToDocument(files[i]!.id, client.id, targetDocId);
      collectedDocIds.add(targetDocId);
      addVerifyFile(targetDocId, files[i]!.id);
      const item = clientDocs.find((row) => row.id === targetDocId);
      if (item) itemOfDoc.set(doc, { name: item.name, created: false });
    }
  }

  // Items for the fund products the list lacked (openspec `altshuler-fetch`):
  // one item per product, created by code with its part as evidence, like the
  // rows of the kinds below. A lost race leaves the part unattached.
  for (const plan of fundPlans) {
    for (const [n, instance] of plan.instances.entries()) {
      const partIndexes = instance.partIndexes.filter((i) => plannedDocIndexes.has(i));
      if (partIndexes.length === 0) continue;
      const partFiles = partIndexes.map((i) => files[i]!);
      const evidence = {
        source: 'fetched_file' as const,
        file_id: partFiles[0]!.id,
        provider: spec.id,
        issuer: spec.siteNameHe,
        session_id: session.id,
      };
      const wanted = { name: instance.name, description: instance.description, paperKey: instance.paperKey };
      // The first item of a still-open row settles it; every other one is added next to it.
      const action = plan.action === 'resolve' && n === 0 ? 'resolve' : 'add';
      const created =
        action === 'resolve'
          ? await clientDocuments.resolveRequired(plan.targetRowId, client.id, [wanted], evidence)
          : await clientDocuments.addInstances(plan.targetRowId, client.id, [wanted], evidence);
      const row = created?.[0] ?? null;
      if (!row) {
        logger.warn('document fetch: item creation for a fund product lost its target, the part stays unattached', {
          clientId: client.id,
          sessionId: session.id,
          product: instance.product,
          action,
          targetRowId: plan.targetRowId,
        });
        continue;
      }
      for (const [k, file] of partFiles.entries()) {
        await clientFiles.linkToDocument(file.id, client.id, row.id);
        addVerifyFile(row.id, file.id);
        itemOfDoc.set(docs[partIndexes[k]!]!, { name: row.name, created: true });
      }
      collectedDocIds.add(row.id);
      logger.info('document fetch: checklist item created for a fund product', {
        clientId: client.id,
        sessionId: session.id,
        product: instance.product,
        action,
        documentId: row.id,
        name: row.name,
        files: partFiles.length,
      });
      recordAudit({
        actorType: 'agent',
        action: 'document_fetch.document_created',
        agentInstanceId: client.agent_instance_id,
        clientId: client.id,
        targetType: 'client_document',
        targetId: row.id,
        detail: {
          clientName: client.name,
          name: row.name,
          kind: instance.product,
          action,
          sessionId: session.id,
          provider: spec.id,
          fileIds: partFiles.map((f) => f.id),
        },
      });
    }
  }

  // How each downloaded file was cut and where each part went (openspec
  // `altshuler-fetch`): one step per file of the site, on the file's own row,
  // so the trace hangs the parts beneath it.
  for (const fileRead of fund?.files ?? []) {
    const modelItemId = fileRead.modelRead?.matchedDocumentId ?? null;
    recordAudit({
      actorType: 'system',
      action: 'document_fetch.file_split',
      severity: fileSplitIsWarning(fileRead.outcome) ? 'warning' : 'info',
      agentInstanceId: client.agent_instance_id,
      clientId: client.id,
      targetType: 'document_file',
      targetId: originals[fileRead.fileIndex]!.file.id,
      detail: fileSplitDetail(
        spec.id,
        client.name,
        fileRead,
        fileRead.partIndexes.map((i) => docs[i]!),
        (part) => itemOfDoc.get(part) ?? null,
        modelItemId ? (clientDocs.find((row) => row.id === modelItemId)?.name ?? null) : null,
      ),
    });
  }

  // Rows for the kinds the list lacked (openspec `phoenix-fetch`): created by
  // code with the fetch as evidence, then the kind's files are attached and
  // the row goes through the same verification as the rest. A lost race (the
  // target row changed under us) falls back to today's linking.
  for (const plan of rowPlans) {
    const planFiles = plan.docIndexes.map((i) => files[i]!);
    const evidence = {
      source: 'fetched_file' as const,
      file_id: planFiles[0]!.id,
      provider: spec.id,
      issuer: spec.siteNameHe,
      session_id: session.id,
    };
    const instance = { name: plan.name, description: plan.description, paperKey: plan.paperKey };
    const created =
      plan.action === 'resolve'
        ? await clientDocuments.resolveRequired(plan.targetRowId, client.id, [instance], evidence)
        : await clientDocuments.addInstances(plan.targetRowId, client.id, [instance], evidence);
    const row = created?.[0] ?? null;
    if (!row) {
      logger.warn('document fetch: row creation for a fetched kind lost its target, falling back to plain linking', {
        clientId: client.id,
        sessionId: session.id,
        kind: plan.kind,
        action: plan.action,
        targetRowId: plan.targetRowId,
      });
      for (const i of plan.docIndexes) {
        const targetDocId = targetDocIdFor(docs[i]!);
        if (!targetDocId) continue;
        await clientFiles.linkToDocument(files[i]!.id, client.id, targetDocId);
        collectedDocIds.add(targetDocId);
        addVerifyFile(targetDocId, files[i]!.id);
      }
      continue;
    }
    for (const file of planFiles) {
      await clientFiles.linkToDocument(file.id, client.id, row.id);
      addVerifyFile(row.id, file.id);
    }
    collectedDocIds.add(row.id);
    logger.info('document fetch: checklist row created for a fetched kind', {
      clientId: client.id,
      sessionId: session.id,
      kind: plan.kind,
      action: plan.action,
      documentId: row.id,
      name: row.name,
      files: planFiles.length,
    });
    recordAudit({
      actorType: 'agent',
      action: 'document_fetch.document_created',
      agentInstanceId: client.agent_instance_id,
      clientId: client.id,
      targetType: 'client_document',
      targetId: row.id,
      detail: {
        clientName: client.name,
        name: row.name,
        kind: plan.kind,
        action: plan.action,
        sessionId: session.id,
        provider: spec.id,
        fileIds: planFiles.map((f) => f.id),
      },
    });
  }
  if (collectedDocIds.size > 0) {
    await clientDocuments.markCollected(client.id, [...collectedDocIds]);
    // Verification pipeline (capital declaration): machine-fetched documents
    // are verified like any other received file — as ONE batch, followed by
    // one planning cycle that reports the outcomes (openspec
    // `verification-reply`). Started at the end of the delivery, below.
    const owningInstance = client.agent_instance_id ? await agentInstances.getById(client.agent_instance_id) : null;
    if (owningInstance && isCollectorType(owningInstance.agent_type)) {
      const targets = [...verifyPairs].map(([documentId, fileIds]) => ({
        documentId,
        fileId: fileIds[0]!,
        otherFileIds: fileIds.slice(1),
      }));
      verification = { instance: owningInstance, targets };
    }
  }

  // The files themselves, as email attachments on the client's collection
  // thread. Not recorded in the messages table (that table is the conversation
  // the LLM replays) — the WhatsApp confirmation above already tells the
  // transcript copies went to the client's email.
  if (canEmail) {
    const instance = client.agent_instance_id ? await agentInstances.getById(client.agent_instance_id) : null;
    const accountant = client.user_id ? await users.getById(client.user_id) : null;
    const displayName =
      [accountant?.hebrew_name?.trim() || accountant?.name, instance?.name].filter(Boolean).join(' – ') || null;
    const messageIds = await messages.listMessageIdsForClient(client.id);
    await sendEmail({
      from: formatFrom(displayName, mailbox!.email_address),
      to: client.email_address,
      subject: spec.delivery.emailSubject(liveParts(), session.tax_year),
      body: ['שלום,', '', ...spec.delivery.emailBodyLines(liveParts(), session.tax_year)].join('\n'),
      inReplyTo: messageIds.at(-1),
      references: messageIds.slice(-20),
      // The files as the site gave them: a file that was cut goes whole, once.
      attachments: originals.map(({ doc }) => ({ filename: doc.filename, content: doc.buffer })),
    });
    for (const { file } of originals) {
      recordAudit({
        actorType: 'agent',
        action: 'email.document_sent',
        agentInstanceId: client.agent_instance_id,
        clientId: client.id,
        targetType: 'document_file',
        targetId: file.id,
        detail: { clientName: client.name, to: client.email_address, filename: file.filename, label: file.label },
      });
    }
  }

  /** The files attached to list items; for a cut file its parts, never its original. */
  const delivered = files.filter((_, i) => !dropped.has(i));
  const firstFile = delivered[0]!;
  await documentFetchSessions.updateStatus(session.id, 'delivered', {
    clientFileId: firstFile.id,
    deliveredAt: new Date(),
  });
  logger.info('document fetch: delivered', {
    sessionId: session.id,
    clientId: client.id,
    fileIds: delivered.map((f) => f.id),
    count: delivered.length,
  });
  recordAudit({
    actorType: 'agent',
    action: 'document_fetch.document_delivered',
    agentInstanceId: client.agent_instance_id,
    clientId: client.id,
    targetType: 'document_fetch_session',
    targetId: session.id,
    detail: {
      clientName: client.name,
      taxYear: session.tax_year,
      fileIds: delivered.map((f) => f.id),
      filenames: delivered.map((f) => f.filename),
      employers: liveParts().map((d) => d.employerName).filter(Boolean),
      // The searches of the download that failed while others delivered files (openspec `migdal-fetch`).
      ...(failedSearches.length > 0 ? { failedSearches: failedSearches.map((f) => `${f.search}: ${f.error}`) } : {}),
      // The lists the site showed, unless the filter step above already holds them.
      ...(siteListsWritten ? {} : siteLists),
    },
  });

  // Let the collector re-plan: mark-collected may have completed the goal, or a
  // follow-up for the remaining documents should be (re)scheduled.
  const replan = (): Promise<void> =>
    withClientLock(client.id, async () => {
      await removeFutureMessage(client.id, 'document_fetch');
      await setFutureMessage(client.id, 'document_fetch');
    });
  if (verification) {
    // The verification pipeline ends with its own planner run, which knows the
    // verdicts: a run started here as well would only write a draft that run
    // throws away. Fire-and-forget — delivery must complete regardless; only a
    // pipeline that broke falls back to the plain re-plan.
    void verifyBatchAndReplan(client, verification.instance, verification.targets).catch(async (err) => {
      logger.error('document-fetch verification pipeline failed', err, { clientId: client.id });
      await replan().catch((replanErr) =>
        logger.error('document-fetch re-plan after a failed verification pipeline failed', replanErr, { clientId: client.id }),
      );
    });
  } else {
    await replan();
  }
  publishClientUpdated(client.id);
}

/**
 * The fund parts of a download: reads the fund of every page of every file
 * from its printed titles, cuts a file of several fund products into one part
 * per product, and asks the model only about a file with no title (openspec
 * `altshuler-fetch`). Nothing here throws: a file that cannot be read or cut
 * is delivered whole.
 */
async function readFundDelivery(fetched: FetchedDocument[], readDocumentType: FetchedProductReader): Promise<FundDelivery> {
  const decisions = await readFetchedFunds(fetched, (doc) => pdfPageTexts(doc.buffer, FUND_READ_MAX_PAGES));
  const delivery = await cutFetchedByFund(
    fetched,
    decisions,
    (doc, pageLists) => cutPdfPages(doc.buffer, pageLists),
    (pages) => pageRunsText(pages, '_'),
  );
  await readUntitledByModel(delivery, readDocumentType);
  return delivery;
}

/** Stores one file of a delivery: its blob and its `client_files` row. Throws when the row already exists. */
async function storeFetchedFile(
  clientId: string,
  messageId: string,
  sessionId: string,
  doc: FetchedDocument,
  row: { providerAttachmentId: string; blobKey: string; label: string | null; analysisStatus: 'not_needed' | 'split' },
): Promise<ClientFileRow> {
  await uploadBlob(row.blobKey, doc.buffer, doc.contentType);
  const file = await clientFiles.insertIfNew({
    clientId,
    messageId,
    providerAttachmentId: row.providerAttachmentId,
    blobKey: row.blobKey,
    filename: doc.filename,
    label: row.label,
    contentType: doc.contentType,
    sizeBytes: doc.buffer.length,
    sha256: createHash('sha256').update(doc.buffer).digest('hex'),
    analysisStatus: row.analysisStatus,
  });
  if (!file) throw new Error(`document fetch: client_files insert returned no row for session ${sessionId}`);
  return file;
}

/**
 * Stores the parts code cut from one downloaded file as child files of its
 * row: same client, same message, the pages of the part, the status "not
 * needed" (openspec `document-fetch`). Returns the child rows in part order,
 * or null when a part could not be stored — then no part stays (rows and
 * blobs removed) and the original goes back to the status of a whole file.
 */
async function storeFundParts(
  original: ClientFileRow,
  parts: FetchedDocument[],
  labelOf: (part: FetchedDocument) => string | null,
): Promise<ClientFileRow[] | null> {
  const blobKeys: string[] = [];
  try {
    const children: ClientFileRow[] = [];
    for (const [n, part] of parts.entries()) {
      const pages = part.cutFrom?.pages ?? [];
      if (!part.fundProduct || pages.length === 0) throw new Error('a fund part without a product or pages');
      const blobKey = `clients/${original.client_id}/${original.provider_attachment_id}/split/${n + 1}-${part.fundProduct}.pdf`;
      blobKeys.push(blobKey);
      await uploadBlob(blobKey, part.buffer, part.contentType);
      const child = await clientFiles.insertIfNew({
        clientId: original.client_id,
        messageId: original.message_id,
        providerAttachmentId: `${original.provider_attachment_id}-${part.fundProduct}`,
        blobKey,
        filename: part.filename,
        label: labelOf(part),
        contentType: part.contentType,
        sizeBytes: part.buffer.length,
        sha256: createHash('sha256').update(part.buffer).digest('hex'),
        analysisStatus: 'not_needed',
        parentFileId: original.id,
        pageFrom: pages[0]!,
        pageTo: pages[pages.length - 1]!,
        pageList: isOneRun(pages) ? null : pages,
      });
      if (!child) throw new Error(`the part ${part.fundProduct} of file ${original.id} is already stored`);
      children.push(child);
    }
    return children;
  } catch (err) {
    logger.error('document fetch: storing the fund parts failed, the file is delivered whole', err, {
      clientId: original.client_id,
      fileId: original.id,
    });
    await clientFiles.deleteChildren(original.id).catch(() => []);
    for (const blobKey of blobKeys) {
      deleteBlob(blobKey).catch((e) => logger.error('fund parts cleanup: blob delete failed', e, { clientId: original.client_id, blobKey }));
    }
    await clientFiles.setAnalysis(original.id, 'not_needed', null);
    return null;
  }
}
