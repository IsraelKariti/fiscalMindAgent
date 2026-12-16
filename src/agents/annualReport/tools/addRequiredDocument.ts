import { z } from 'zod';
import { emptyChanges, instancesOnSelfEvidentFile, validateProvenByFile, type ResolvedInstance } from '../../declarationOfCapital/decisionSchema.js';
import { calledName, EVIDENCE_PARAMS, evidenceOf } from '../../declarationOfCapital/decisionTools.js';
import { attempt, clientQuote, refuse, text, type ListLine, type StandaloneTool } from './types.js';

const MAX_NAME = 200;

/** Two names that differ only in letter case or spaces are the same name. */
const sameName = (a: string, b: string): boolean => {
  const plain = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
  return plain(a) === plain(b);
};

const isOpen = (line: ListLine): boolean => line.status === 'unresolved' || line.status === 'not_required';

/**
 * Adds one document of one type (openspec `annual-report-planner-tools`,
 * "Adding a required document is one call of its own"). The line of the type
 * is still open or was marked not required → that line becomes the document;
 * otherwise a new line of the type is added. The call itself means that the
 * type is needed: no other call goes before it or beside it.
 */
export const addRequiredDocument: StandaloneTool = {
  name: 'add_required_document_to_client_list',
  sharedName: 'add_instance',
  endsRun: false,
  description:
    "Add ONE concrete document the client needs to bring to the list, on the client's own words. Works alone: it also says that this document type is needed. One call per document: two employers = two calls with the same document_id. While the type's line is open, or was marked not required, that line becomes the document; otherwise a new line of the type is added. Instead of the quote, a SELF-EVIDENT file (its content analysis says so) may be the proof. Files in file_ids are attached and checked at once. The result gives the document's id and the outcome of the check.",
  params: z
    .object({
      document_id: z.string().describe('The id of any line of this document type in the list.'),
      name: z.string().describe('Specific document name, with the employer, or the company of a bank / fund / policy.'),
      description: z.string().describe("Short description; '' when none."),
      already_provided: z.boolean().describe('true when the client says the office already holds this document.'),
      file_ids: z.array(z.string()).describe('Ids of already-received files that ARE this document; [] when none.'),
      ...EVIDENCE_PARAMS,
      proven_by_file_id: z.string().describe("Instead of the quote: the id of a SELF-EVIDENT file that IS this document; '' otherwise."),
    })
    .strict(),
  check(call, view) {
    const tool = calledName(call);
    const { ctx, lines } = view;
    const intake = ctx.intake;
    if (!intake) return refuse(`${tool}: this client has no document list`);
    const documentId = text(call, 'document_id');
    const line = lines.find((l) => l.id === documentId);
    if (!line) return refuse(`${tool}: document ${documentId} is not a line of this client's list — give the id of a line of the document type`);
    if (line.typeKey === null) return refuse(`${tool}: "${line.name}" belongs to no document type — give the id of a line of the document type`);
    const name = text(call, 'name');
    if (name === '') return refuse(`${tool}: the name is empty — name the concrete document, with the employer or the company`);
    if (name.length > MAX_NAME) return refuse(`${tool}: the name has ${name.length} characters — give at most ${MAX_NAME}`);
    const ofType = lines.filter((l) => l.typeKey === line.typeKey);
    const documents = ofType.filter((l) => !isOpen(l) && l.status !== 'retired');
    const open = isOpen(line) ? line : ofType.find(isOpen);
    if (!line.multiInstance && documents.length > 0) {
      return refuse(`${tool}: this document type allows one document only, and the list already has it: "${documents[0]!.name}", id ${documents[0]!.id}`);
    }
    return attempt(() => {
      const what = `${tool} "${name.slice(0, 80)}"`;
      const provenBy = text(call, 'proven_by_file_id');
      const asked: ResolvedInstance[] = [
        {
          name,
          description: text(call, 'description') || null,
          alreadyProvided: call.args.already_provided === true,
          fileIds: [...new Set(Array.isArray(call.args.file_ids) ? call.args.file_ids.map(String) : [])],
          paperKey: null,
          statedCost: null,
          statedVehicle: null,
        },
      ];
      // A quote wins when both are given.
      const proof =
        evidenceOf(call.args) === null && provenBy !== ''
          ? validateProvenByFile(
              provenBy,
              { kind: 'resolve', row: { id: line.id, status: 'unresolved', typeKey: line.typeKey, multiInstance: line.multiInstance }, instances: asked },
              intake,
              what,
            )
          : clientQuote(call, view, what);
      if ('source' in proof && proof.source !== 'self_evident_file') throw new Error(`${what}: file ${provenBy} proves no document of this type — quote the client instead`);
      // The document of a self-evident file takes the company its file names.
      const instances = instancesOnSelfEvidentFile(asked, proof, intake);
      const twin = documents.find((d) => sameName(d.name, instances[0]!.name));
      if (twin) {
        throw new Error(`${tool}: the list already has "${twin.name}", id ${twin.id} — use that id; add another document only under a name that tells the two apart`);
      }
      const changes = emptyChanges();
      if (open) changes.resolutions.push({ documentId: open.id, resolution: 'required', instances, evidence: proof });
      else changes.addedInstances.push({ anchorDocumentId: line.id, instances, evidence: proof });
      return { kind: 'change_list', changes };
    });
  },
};
