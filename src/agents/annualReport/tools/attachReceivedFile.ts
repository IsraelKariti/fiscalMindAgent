import { z } from 'zod';
import { calledName, EVIDENCE_PARAMS, evidenceOf } from '../../declarationOfCapital/decisionTools.js';
import type { EvidenceRef } from '../../declarationOfCapital/decisionSchema.js';
import { annualAttachFileIsReceived } from '../checks/planner/annualAttachFileIsReceived.js';
import { annualAttachFileNotCut } from '../checks/planner/annualAttachFileNotCut.js';
import { annualAttachFileReadable } from '../checks/planner/annualAttachFileReadable.js';
import { annualAttachLineIsDocument } from '../checks/planner/annualAttachLineIsDocument.js';
import { annualDocumentIdOnList } from '../checks/planner/annualDocumentIdOnList.js';
import { accept, clientQuote, refuse, text, type StandaloneTool } from './types.js';

/**
 * Files one received file under the document it is. One call is enough: the
 * document is marked received and checked in the same step (openspec
 * `annual-report-planner-tools`, "File without a second call"). The company
 * check and the split per company run over all the files of the step together.
 */
export const attachReceivedFile: StandaloneTool = {
  name: 'attach_received_file_to_required_document',
  doesHe: 'מצרף קובץ שהתקבל למסמך ברשימה. המערכת בודקת את הקובץ מיד ומחזירה את התוצאה.',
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
    const unknownFile = annualAttachFileIsReceived(tool, fileId, file);
    if (!file || unknownFile) return refuse(unknownFile!);
    const badFile = annualAttachFileNotCut(tool, fileId, file) ?? annualAttachFileReadable(tool, fileId, file);
    if (badFile) return refuse(badFile);
    const line = view.lines.find((l) => l.id === documentId);
    const unknownLine = annualDocumentIdOnList(tool, documentId, line);
    if (!line || unknownLine) return refuse(unknownLine!);
    const notDocument = annualAttachLineIsDocument(tool, line);
    if (notDocument) return refuse(notDocument);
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
