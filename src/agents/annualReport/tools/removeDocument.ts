import { z } from 'zod';
import { emptyChanges } from '../../declarationOfCapital/decisionSchema.js';
import { calledName, EVIDENCE_PARAMS } from '../../declarationOfCapital/decisionTools.js';
import { annualDocumentIdOnList } from '../checks/planner/annualDocumentIdOnList.js';
import { annualLineNotAlreadyNotRequired } from '../checks/planner/annualLineNotAlreadyNotRequired.js';
import { annualRemoveDocumentNotRemoved } from '../checks/planner/annualRemoveDocumentNotRemoved.js';
import { annualRemoveLineHasDocumentType } from '../checks/planner/annualRemoveLineHasDocumentType.js';
import { annualRemoveLineIsDocument } from '../checks/planner/annualRemoveLineIsDocument.js';
import { attempt, clientQuote, refuse, text, type StandaloneTool } from './types.js';

/** Removes one document that is on the list and is not needed after all, on the client's words. */
export const removeDocument: StandaloneTool = {
  name: 'remove_document_from_client_list',
  doesHe: 'מסיר מהרשימה מסמך שכבר נמצא בה ולא נדרש יותר, לפי דברי הלקוח.',
  sharedName: 'retire_document',
  endsRun: false,
  description:
    "Remove ONE document that is already on the list and is not needed after all (the client corrected themselves, or another document takes its place), on the client's own words. Works alone. An open line that was never a document is settled with mark_document_type_as_not_required.",
  params: z.object({ document_id: z.string().describe('The id of the document to remove.'), ...EVIDENCE_PARAMS }).strict(),
  check(call, view) {
    const tool = calledName(call);
    const documentId = text(call, 'document_id');
    const line = view.lines.find((l) => l.id === documentId);
    const unknownLine = annualDocumentIdOnList(tool, documentId, line);
    if (!line || unknownLine) return refuse(unknownLine!);
    const fault =
      annualRemoveLineHasDocumentType(tool, line) ??
      annualRemoveLineIsDocument(tool, line) ??
      annualLineNotAlreadyNotRequired(tool, line) ??
      annualRemoveDocumentNotRemoved(tool, line);
    if (fault) return refuse(fault);
    return attempt(() => {
      const changes = emptyChanges();
      changes.retired.push({ documentId, evidence: clientQuote(call, view, `${tool} of "${line.name}"`) });
      return { kind: 'change_list', changes };
    });
  },
};
