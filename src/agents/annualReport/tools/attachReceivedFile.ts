import { z } from 'zod';
import { calledName, EVIDENCE_PARAMS, evidenceOf } from '../../declarationOfCapital/decisionTools.js';
import type { EvidenceRef } from '../../declarationOfCapital/decisionSchema.js';
import { isQuarantined, isSplitParent } from '../../shared/fileEvidence.js';
import { accept, clientQuote, refuse, text, type StandaloneTool } from './types.js';

/**
 * Files one received file under the document it is. One call is enough: the
 * document is marked received and checked in the same step (openspec
 * `annual-report-planner-tools`, "File without a second call"). The company
 * check and the split per company run over all the files of the step together.
 */
export const attachReceivedFile: StandaloneTool = {
  name: 'attach_received_file_to_required_document',
  sharedName: 'tie_file',
  endsRun: false,
  description:
    'A received file IS this document of the list. Works alone: the system marks the document received, checks it at once, and the result is the outcome (approved with the facts read / rejected with the reasons / not yet checked). One call per file. Evidence ("" / "") is needed only when the code cannot confirm the company of the file or of the document.',
  params: z.object({ file_id: z.string(), document_id: z.string(), ...EVIDENCE_PARAMS }).strict(),
  check(call, view) {
    const tool = calledName(call);
    const fileId = text(call, 'file_id');
    const documentId = text(call, 'document_id');
    const file = view.files.find((f) => f.id === fileId);
    if (!file) return refuse(`${tool}: file ${fileId} is not a received file of this client`);
    if (isSplitParent(file)) return refuse(`${tool}: file ${fileId} holds several documents and was cut into parts — attach each part on its own`);
    if (isQuarantined(file)) return refuse(`${tool}: file ${fileId} could not be read safely, so it counts as no document — ask the client to send it again`);
    const line = view.lines.find((l) => l.id === documentId);
    if (!line) return refuse(`${tool}: document ${documentId} is not a line of this client's list`);
    if (line.status === 'unresolved' || line.status === 'not_required') {
      const why = line.status === 'unresolved' ? 'the line is still open' : 'it is marked not required';
      return refuse(`${tool}: "${line.name}" is not a document the client was asked for (${why}) — add the document with add_required_document_to_client_list and name this file in file_ids`);
    }
    // A quote that is not the client's is no evidence; the company check then decides without it.
    let evidence: EvidenceRef | null = null;
    if (evidenceOf(call.args) !== null) {
      try {
        evidence = clientQuote(call, view, tool);
      } catch {
        evidence = null;
      }
    }
    return accept({ kind: 'receive', file: { file_id: fileId, document_id: documentId, evidence }, outsideDocumentId: null });
  },
};
