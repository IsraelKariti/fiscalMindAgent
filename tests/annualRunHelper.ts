import { startAnnualRun, type AnnualRun, type AnnualRunInput } from '../evals/annualRun.js';
import { ANNUAL_REPORT_TOOLS } from '../src/agents/annualReport/tools/index.js';
import { ANNUAL_REPORT_QUESTIONS } from '../src/agents/annualReport/questions.js';
import { ANNUAL_REPORT_DOCUMENT_CATALOG } from '../src/agents/annualReport/catalog.js';
import type { QuestionnaireState } from '../src/agents/annualReport/questionnaire.js';
import { getCatalogType } from '../src/agents/declarationOfCapital/catalog.js';
import type { DecisionContext, IntakeDecisionState } from '../src/agents/declarationOfCapital/decisionSchema.js';
import type { ToolCall } from '../src/agents/declarationOfCapital/decisionTools.js';
import type { ClientDocumentRow, ClientFileRow } from '../src/db/types.js';

/** An annual report client in memory, for the unit tests of the standalone tools (openspec `annual-report-planner-tools`). */
export interface TestClient {
  /** The client's messages: id -> text. */
  messages?: Record<string, string>;
  /** Lines that are not open: id (default `doc-<type>`) -> what differs. */
  lines?: { id?: string; type: string | null; status: string; name?: string }[];
  files?: Partial<ClientFileRow>[];
  /** The answers stored before the run: question key -> option ids, or the text of a free-text question. 'all' = every question that is asked of a single employee. */
  answered?: Record<string, readonly string[] | string> | 'all';
  /** Whether the client approved the summary; default true, the stage where documents are collected. */
  approved?: boolean;
  ctx?: Partial<DecisionContext>;
  intake?: Partial<IntakeDecisionState>;
  fileCheck?: AnnualRunInput['fileCheck'];
  trigger?: string;
  /** false = only the given lines; default: every other type of the catalog has an open line. */
  openLines?: boolean;
}

export const call = (name: string, args: Record<string, unknown>): ToolCall => ({ name, args });

/** A call that adds a document, with nothing in the parameters the test does not name. */
export const add = (over: Record<string, unknown>): ToolCall =>
  call('add_required_document_to_client_list', {
    document_id: 'doc-ar_form_106',
    name: '',
    description: '',
    already_provided: false,
    file_ids: [],
    evidence_message_id: 'm1',
    evidence_quote: '',
    proven_by_file_id: '',
    ...over,
  });
export const notRequired = (documentId: string, quote: string, message = 'm1'): ToolCall =>
  call('mark_document_type_as_not_required', { document_id: documentId, evidence_message_id: message, evidence_quote: quote });
export const remove = (documentId: string, quote: string, message = 'm1'): ToolCall =>
  call('remove_document_from_client_list', { document_id: documentId, evidence_message_id: message, evidence_quote: quote });
export const attach = (fileId: string, documentId: string): ToolCall =>
  call('attach_received_file_to_required_document', { file_id: fileId, document_id: documentId, evidence_message_id: '', evidence_quote: '' });
export const answer = (questionKey: string, quote: string, optionIds: readonly string[] = ['yes'], text = ''): ToolCall =>
  call('record_client_answer_to_intake_question', { question_key: questionKey, option_ids: optionIds, answer: text, quote });
export const askNext = (reply = ''): ToolCall => call('ask_next_questionnaire_question', { reply_before_question: reply, reasoning: 'r' });

/** Every question a single employee with nothing else is asked, answered. */
export const ALL_ANSWERED: Record<string, readonly string[] | string> = {
  marital_status: ['single'],
  worked_as_employee: ['yes'],
  ...Object.fromEntries(['received_pension', 'own_business', 'private_life_insurance', 'rent_income', 'securities_investments', 'income_abroad', 'asset_sale', 'other_income', 'note_to_advisor'].map((key) => [key, ['no']])),
  ...Object.fromEntries(['ni_benefits', 'tax_credits', 'grants'].map((key) => [key, ['none']])),
};
export const questionnaireOf = (answered: Record<string, readonly string[] | string>, approved: boolean): QuestionnaireState => ({
  questions: ANNUAL_REPORT_QUESTIONS,
  answers: new Map(Object.entries(answered).map(([key, a]) => [key, typeof a === 'string' ? { optionIds: [], text: a } : { optionIds: [...a], text: '' }])),
  approved,
});
export const say = (text = 'תודה, קיבלתי'): ToolCall => call('send_free_text_whatsapp_message_to_client', { text, reasoning: 'r' });
export const finish: ToolCall = call('finish_collection_because_everything_is_settled', { reasoning: 'r' });
export const stayQuiet: ToolCall = call('end_run_without_sending_a_message', { reason: 'הלקוח רק אמר תודה' });
export const askOffice: ToolCall = call('ask_office_team_a_question', { question: 'האם צריך אישור?', why: 'מקרה חריג', evidence_message_id: '' });

const catalogName = (type: string): string => getCatalogType(type)?.shortNameHe ?? type;

export function testDocuments({ lines = [], openLines = true }: TestClient): ClientDocumentRow[] {
  const row = (id: string, type: string | null, status: string, name: string) =>
    ({ id, client_id: 'c1', name, description: null, type_key: type, paper_key: null, status, verification: null }) as unknown as ClientDocumentRow;
  const given = lines.map((l) => row(l.id ?? `doc-${l.type}`, l.type, l.status, l.name ?? (l.type ? catalogName(l.type) : 'מסמך')));
  const covered = new Set(lines.map((l) => l.type));
  return [...given, ...(openLines ? ANNUAL_REPORT_DOCUMENT_CATALOG.filter((t) => !covered.has(t.key)).map((t) => row(`doc-${t.key}`, t.key, 'unresolved', catalogName(t.key))) : [])];
}

/** The same context the live system builds from the list (plan.ts `buildIntakeState`), with the texts of the test. */
function intakeStateOf(client: TestClient): (documents: ClientDocumentRow[]) => IntakeDecisionState {
  const isOpen = (d: ClientDocumentRow) => d.status === 'unresolved' || d.status === 'not_required';
  const multi = (d: ClientDocumentRow) => (d.type_key ? getCatalogType(d.type_key)?.multiInstance : undefined) ?? false;
  return (documents) => ({
    resolvable: documents.filter(isOpen).map((d) => ({ id: d.id, status: d.status as 'unresolved' | 'not_required', typeKey: d.type_key, multiInstance: multi(d) })),
    typedRows: documents.filter((d) => d.type_key !== null && !isOpen(d)).map((d) => ({ id: d.id, name: d.name, status: d.status, typeKey: d.type_key, multiInstance: multi(d), paperKey: null })),
    inboundTexts: new Map(Object.entries(client.messages ?? {}).map(([id, text]) => [id, `\n${text}`])),
    allSettled: documents.every((d) => ['approved', 'stated', 'not_required', 'retired'].includes(d.status)),
    ...client.intake,
  });
}

export function startTestRun(client: TestClient = {}): AnnualRun {
  const documents = testDocuments(client);
  const intakeOf = intakeStateOf(client);
  const answered = client.answered === 'all' ? ALL_ANSWERED : (client.answered ?? {});
  return startAnnualRun({
    ctx: {
      windowOpen: true,
      templates: [],
      tools: ANNUAL_REPORT_TOOLS,
      questionnaire: questionnaireOf(answered, client.approved ?? true),
      fixedReminders: { now: new Date('2027-01-18T09:00:00Z'), timeZone: 'Asia/Jerusalem', dueDate: '2027-04-30', next: null },
      intake: intakeOf(documents),
      ...client.ctx,
    },
    documents,
    files: (client.files ?? []).map((f) => ({ client_id: 'c1', client_document_id: null, parent_file_id: null, filename: `${f.id}.pdf`, analysis_status: 'done', analysis: null, ...f }) as ClientFileRow),
    intakeOf,
    decides: new Map(ANNUAL_REPORT_QUESTIONS.map((q) => [q.key, q.decides])),
    timeZone: 'Asia/Jerusalem',
    ...(client.trigger ? { trigger: client.trigger } : {}),
    ...(client.fileCheck ? { fileCheck: client.fileCheck } : {}),
  });
}

/** Plays steps and returns the result texts of each step, in the order the calls were written. */
export async function play(run: AnnualRun, ...steps: ToolCall[][]): Promise<string[][]> {
  const out: string[][] = [];
  for (const calls of steps) out.push((await run.step(calls)).results.map((r) => r.output));
  return out;
}

/** The status of every line of a type, with its name. */
export const linesOf = (run: AnnualRun, type: string): string[] =>
  run
    .outcome()
    .documents.filter((d) => d.type_key === type)
    .map((d) => `${d.name} · ${d.status}`);
