import * as llmUsage from '../../../db/queries/llmUsage.js';
import type { ClientDocumentRow, ClientRow } from '../../../db/types.js';
import { logger } from '../../../util/logger.js';
import type { CollectorProfile } from '../../shared/collectorProfileTypes.js';
import { analyzeFile, isAnalyzable } from '../analyzeFile.js';
import { classifierCandidates } from '../analyzeFileRules.js';
import type { FetchedProductReader } from './fetchedKinds.js';

/**
 * The model reader of the product read (fetchedKinds.ts · resolveFetchedKinds,
 * openspec `harel-provident-fund-kind`): one `file_classification` call on a
 * downloaded file, of which the catalog type and the matched list item are
 * used. It runs only for a file the code could not decide from its text
 * (openspec `phoenix-provident-fund-kind`). The file is not
 * saved yet at this point, so the call is logged with the client and the file
 * name, without a file id; nothing of the answer is stored on the file, whose
 * analysis status stays "not needed" (openspec `document-fetch`).
 *
 * Throws when the call fails: the caller counts a failed read as no answer.
 */
export function fetchedProductReader(
  client: Pick<ClientRow, 'id' | 'user_id' | 'agent_instance_id'>,
  taxYear: number,
  clientDocs: readonly ClientDocumentRow[],
  profile: CollectorProfile,
): FetchedProductReader {
  const requiredDocuments = classifierCandidates(clientDocs);
  return async (doc) => {
    if (!isAnalyzable(doc.contentType, doc.buffer.length)) return null;
    const { analysis, usage, model } = await analyzeFile(doc.buffer, doc.contentType, doc.filename, requiredDocuments, taxYear, {
      profile,
      log: {
        userId: client.user_id,
        agentInstanceId: client.agent_instance_id,
        clientId: client.id,
        purpose: 'file_classification',
      },
    });
    if (client.user_id) await llmUsage.add(client.user_id, client.agent_instance_id, model, usage);
    logger.info('document fetch: product read from a fetched file', {
      clientId: client.id,
      filename: doc.filename,
      accountNumber: doc.accountNumber ?? null,
      documentType: analysis.document_type ?? null,
      matchedDocumentId: analysis.matched_document_id ?? null,
    });
    return { documentType: analysis.document_type ?? null, matchedDocumentId: analysis.matched_document_id ?? null };
  };
}
