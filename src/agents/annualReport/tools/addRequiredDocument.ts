import { z } from 'zod';
import { emptyChanges, instancesOnSelfEvidentFile, validateProvenByFile, type ResolvedInstance } from '../../declarationOfCapital/decisionSchema.js';
import { calledName, EVIDENCE_PARAMS, evidenceOf } from '../../declarationOfCapital/decisionTools.js';
import { annualAddClientHasDocumentList } from '../checks/planner/annualAddClientHasDocumentList.js';
import { annualAddDocumentIdOnList } from '../checks/planner/annualAddDocumentIdOnList.js';
import { annualAddFileProvesDocumentType } from '../checks/planner/annualAddFileProvesDocumentType.js';
import { annualAddLineHasDocumentType } from '../checks/planner/annualAddLineHasDocumentType.js';
import { annualAddNameLength } from '../checks/planner/annualAddNameLength.js';
import { annualAddNameNotOnList } from '../checks/planner/annualAddNameNotOnList.js';
import { annualAddOneDocumentPerType } from '../checks/planner/annualAddOneDocumentPerType.js';
import { attempt, clientQuote, refuse, text, type ListLine, type StandaloneTool } from './types.js';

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
  doesHe: 'מוסיף לרשימה מסמך מסוים אחד שהלקוח צריך להביא, לפי דברי הלקוח.',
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
    const noList = annualAddClientHasDocumentList(tool, intake);
    if (!intake || noList) return refuse(noList!);
    const documentId = text(call, 'document_id');
    const line = lines.find((l) => l.id === documentId);
    const unknownLine = annualAddDocumentIdOnList(tool, documentId, line);
    if (!line || unknownLine) return refuse(unknownLine!);
    const noType = annualAddLineHasDocumentType(tool, line);
    if (noType) return refuse(noType);
    const name = text(call, 'name');
    const badName = annualAddNameLength(tool, name);
    if (badName) return refuse(badName);
    const ofType = lines.filter((l) => l.typeKey === line.typeKey);
    const documents = ofType.filter((l) => !isOpen(l) && l.status !== 'retired');
    const open = isOpen(line) ? line : ofType.find(isOpen);
    const oneOnly = annualAddOneDocumentPerType(tool, line.multiInstance, documents);
    if (oneOnly) return refuse(oneOnly);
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
      const wrongProof = annualAddFileProvesDocumentType(what, provenBy, 'source' in proof ? proof.source : null);
      // The first half repeats the check for the compiler only: past this line the proof is a quote or a self-evident file.
      if (('source' in proof && proof.source !== 'self_evident_file') || wrongProof) throw new Error(wrongProof!);
      // The document of a self-evident file takes the company its file names.
      const instances = instancesOnSelfEvidentFile(asked, proof, intake);
      const sameNameOnList = annualAddNameNotOnList(tool, instances[0]!.name, documents);
      if (sameNameOnList) throw new Error(sameNameOnList);
      const changes = emptyChanges();
      if (open) changes.resolutions.push({ documentId: open.id, resolution: 'required', instances, evidence: proof });
      else changes.addedInstances.push({ anchorDocumentId: line.id, instances, evidence: proof });
      return { kind: 'change_list', changes };
    });
  },
};
