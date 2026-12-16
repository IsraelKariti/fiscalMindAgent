import { z } from 'zod';
import { emptyChanges } from '../../declarationOfCapital/decisionSchema.js';
import { calledName, EVIDENCE_PARAMS } from '../../declarationOfCapital/decisionTools.js';
import { attempt, clientQuote, refuse, text, type StandaloneTool } from './types.js';

/** Removes one document that is on the list and is not needed after all, on the client's words. */
export const removeDocument: StandaloneTool = {
  name: 'remove_document_from_client_list',
  sharedName: 'retire_document',
  endsRun: false,
  description:
    "Remove ONE document that is already on the list and is not needed after all (the client corrected themselves, or another document takes its place), on the client's own words. Works alone. An open line that was never a document is settled with mark_document_type_as_not_required.",
  params: z.object({ document_id: z.string().describe('The id of the document to remove.'), ...EVIDENCE_PARAMS }).strict(),
  check(call, view) {
    const tool = calledName(call);
    const documentId = text(call, 'document_id');
    const line = view.lines.find((l) => l.id === documentId);
    if (!line) return refuse(`${tool}: document ${documentId} is not a line of this client's list`);
    if (line.typeKey === null) return refuse(`${tool}: "${line.name}" belongs to no document type, the office added it — only the office removes it`);
    if (line.status === 'unresolved') return refuse(`${tool}: "${line.name}" is an open line, not a document — settle it with mark_document_type_as_not_required`);
    if (line.status === 'not_required') return refuse(`${tool}: "${line.name}" is already marked not required — nothing to do`);
    if (line.status === 'retired') return refuse(`${tool}: "${line.name}" was already removed — nothing to do`);
    return attempt(() => {
      const changes = emptyChanges();
      changes.retired.push({ documentId, evidence: clientQuote(call, view, `${tool} of "${line.name}"`) });
      return { kind: 'change_list', changes };
    });
  },
};
