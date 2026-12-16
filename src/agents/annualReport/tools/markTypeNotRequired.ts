import { z } from 'zod';
import { emptyChanges } from '../../declarationOfCapital/decisionSchema.js';
import { calledName, EVIDENCE_PARAMS } from '../../declarationOfCapital/decisionTools.js';
import { attempt, clientQuote, refuse, text, type StandaloneTool } from './types.js';

/** Settles one open line: the client does not have this (openspec `annual-report-planner-tools`, "Marking a document type as not required is one call of its own"). */
export const markTypeNotRequired: StandaloneTool = {
  name: 'mark_document_type_as_not_required',
  sharedName: 'set_required',
  endsRun: false,
  description:
    'Settle ONE open line of the list as not needed, because the client said in their own words that they do not have it. Works alone. One call per line; one quote may serve several lines ("I have no business" settles every line of a business). A file is never the proof. A document the client was already asked for is removed with remove_document_from_client_list.',
  params: z.object({ document_id: z.string().describe('The id of the open line.'), ...EVIDENCE_PARAMS }).strict(),
  check(call, view) {
    const tool = calledName(call);
    const documentId = text(call, 'document_id');
    const line = view.lines.find((l) => l.id === documentId);
    if (!line) return refuse(`${tool}: document ${documentId} is not a line of this client's list`);
    if (line.status === 'not_required') return refuse(`${tool}: "${line.name}" is already marked not required — nothing to do`);
    if (line.status === 'retired') return refuse(`${tool}: "${line.name}" was already removed from the list — nothing to do`);
    if (line.status !== 'unresolved') {
      return refuse(`${tool}: "${line.name}" is not an open line, it is a document of the list (${line.status}) — a document is removed with remove_document_from_client_list`);
    }
    return attempt(() => {
      const changes = emptyChanges();
      changes.resolutions.push({ documentId, resolution: 'not_required', evidence: clientQuote(call, view, `${tool} of "${line.name}"`) });
      return { kind: 'change_list', changes };
    });
  },
};
