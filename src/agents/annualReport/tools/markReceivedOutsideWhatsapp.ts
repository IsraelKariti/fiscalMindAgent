import { z } from 'zod';
import { calledName } from '../../declarationOfCapital/decisionTools.js';
import { annualDocumentIdOnList } from '../checks/planner/annualDocumentIdOnList.js';
import { annualOutsideDocumentWaitsForClient } from '../checks/planner/annualOutsideDocumentWaitsForClient.js';
import { annualOutsideLineIsDocument } from '../checks/planner/annualOutsideLineIsDocument.js';
import { accept, refuse, text, type StandaloneTool } from './types.js';

/** The client says the office got this document another way: it waits for the accountant as claimed. */
export const markReceivedOutsideWhatsapp: StandaloneTool = {
  name: 'mark_document_as_received_outside_whatsapp',
  doesHe: 'מסמן מסמך שהלקוח מסר למשרד בדרך אחרת, בלי קובץ בשיחה. המסמך ממתין לאישור של רואה החשבון.',
  sharedName: 'mark_collected',
  endsRun: false,
  description:
    'The client says this document already reached the office another way (email, by hand, fax), and there is no file of it in this thread. It waits for the accountant as "claimed". Never for a document whose file is here: attach that file with attach_received_file_to_required_document, which also marks it received.',
  params: z.object({ document_id: z.string() }).strict(),
  check(call, view) {
    const tool = calledName(call);
    const documentId = text(call, 'document_id');
    const line = view.lines.find((l) => l.id === documentId);
    const unknownLine = annualDocumentIdOnList(tool, documentId, line);
    if (!line || unknownLine) return refuse(unknownLine!);
    const fault = annualOutsideLineIsDocument(tool, line) ?? annualOutsideDocumentWaitsForClient(tool, line);
    if (fault) return refuse(fault);
    return accept({ kind: 'receive', file: null, outsideDocumentId: documentId });
  },
};
