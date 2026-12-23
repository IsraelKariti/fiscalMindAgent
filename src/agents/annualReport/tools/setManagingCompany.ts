import { z } from 'zod';
import { emptyChanges } from '../../declarationOfCapital/decisionSchema.js';
import { judgeSetCompany } from '../../declarationOfCapital/decisionJudge.js';
import { EVIDENCE_PARAMS } from '../../declarationOfCapital/decisionTools.js';
import { attempt, type StandaloneTool } from './types.js';

/** Names the company of a fund / account / policy line that names none (openspec `item-company-clarification`). */
export const setManagingCompany: StandaloneTool = {
  name: 'set_managing_company_of_document',
  doesHe: 'רושם את החברה שמנהלת קופה, חשבון או פוליסה, כשהחברה לא הייתה ידועה.',
  sharedName: 'set_company',
  endsRun: false,
  description:
    'Write the company that manages a waiting fund / account / policy line whose line says "חברה: לא ידועה", on the client\'s own words: the line keeps its id and status and its name gains the company. Works alone. One line per call; a further company the client names for the same line is a new document (add_required_document_to_client_list).',
  params: z.object({ document_id: z.string(), company: z.string().describe('The company as the client named it.'), ...EVIDENCE_PARAMS }).strict(),
  check: (call, view) => attempt(() => ({ kind: 'change_list', changes: { ...emptyChanges(), setCompanies: [judgeSetCompany(call, view.ctx, [])] } })),
};
