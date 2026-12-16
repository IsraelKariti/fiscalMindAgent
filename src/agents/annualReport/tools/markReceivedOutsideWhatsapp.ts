import { z } from 'zod';
import { calledName } from '../../declarationOfCapital/decisionTools.js';
import { accept, refuse, text, type StandaloneTool } from './types.js';

/** The client says the office got this document another way: it waits for the accountant as claimed. */
export const markReceivedOutsideWhatsapp: StandaloneTool = {
  name: 'mark_document_as_received_outside_whatsapp',
  sharedName: 'mark_collected',
  endsRun: false,
  description:
    'The client says this document already reached the office another way (email, by hand, fax), and there is no file of it in this thread. It waits for the accountant as "claimed". Never for a document whose file is here: attach that file with attach_received_file_to_required_document, which also marks it received.',
  params: z.object({ document_id: z.string() }).strict(),
  check(call, view) {
    const tool = calledName(call);
    const documentId = text(call, 'document_id');
    const line = view.lines.find((l) => l.id === documentId);
    if (!line) return refuse(`${tool}: document ${documentId} is not a line of this client's list`);
    if (line.status === 'unresolved' || line.status === 'not_required') {
      return refuse(`${tool}: "${line.name}" is not a document the client was asked for — add it with add_required_document_to_client_list and already_provided true`);
    }
    if (line.status !== 'pending') return refuse(`${tool}: "${line.name}" does not wait for the client (${line.status}) — nothing to mark`);
    return accept({ kind: 'receive', file: null, outsideDocumentId: documentId });
  },
};
