import type { IntakeOption, IntakeQuestion } from '../shared/collectorProfileTypes.js';
import type { ClientAnswerRow } from '../../db/types.js';
import { TYPES_NOT_ASKED, TYPE_WANTED_BY } from './questions.js';

/**
 * The rules of the fixed questionnaire (openspec `questionnaire-conversation`),
 * pure: which questions are due, what comes next, what a tap or a typed text
 * means, what the summary says and which document types the answers rule out.
 * The next step is always computed from the stored answers, never stored, so a
 * pause, a crash or a correction needs no repair. The sending and the storing
 * are in questionnaireSend.ts.
 */

/** A stored answer as the rules read it. */
export interface GivenAnswer {
  optionIds: readonly string[];
  /** The free text, or what the client added beyond the options; '' = nothing. */
  text: string;
}

/** The client's answers by question key; the reply to the summary is here too, under SUMMARY_KEY. */
export type GivenAnswers = ReadonlyMap<string, GivenAnswer>;

/** Everything the rules need to know about one client's questionnaire. */
export interface QuestionnaireState {
  questions: readonly IntakeQuestion[];
  answers: GivenAnswers;
  /** The client approved the summary. */
  approved: boolean;
}

export const givenAnswersOf = (rows: readonly Pick<ClientAnswerRow, 'question_key' | 'option_ids' | 'free_text'>[]): GivenAnswers =>
  new Map(rows.map((r) => [r.question_key, { optionIds: r.option_ids, text: r.free_text }]));

/** The summary is answered like a question; its answer is stored under this key and is no question of the list. */
export const SUMMARY_KEY = 'summary';
export const SUMMARY_QUESTION: IntakeQuestion = {
  key: SUMMARY_KEY,
  textHe: 'אלה התשובות שקיבלתי:',
  topicHe: 'אישור הסיכום',
  kind: 'one',
  options: [
    { id: 'all_correct', labelHe: 'הכל נכון' },
    { id: 'needs_fix', labelHe: 'צריך לתקן' },
  ],
  decides: [],
};

/** What "what to correct?" is stored under on its message: a text the client answers freely. */
export const CORRECTION_KEY = 'correction';
export const CORRECTION_TEXT = 'מה לתקן?';

/** What the questionnaire needs from the client now. */
export type QuestionnaireStep = { kind: 'ask'; question: IntakeQuestion } | { kind: 'ask_correction' } | { kind: 'summary' } | { kind: 'approved' };

const holds = (answers: GivenAnswers, key: string, options: readonly string[]): boolean => (answers.get(key)?.optionIds ?? []).some((id) => options.includes(id));

export const isMarried = (answers: GivenAnswers): boolean => holds(answers, 'marital_status', ['married']);

/** Whether a question is asked of this client: its condition holds, on an answer whose own question is due. */
export function isDue(questions: readonly IntakeQuestion[], question: IntakeQuestion, answers: GivenAnswers): boolean {
  const when = question.dueWhen;
  if (!when) return true;
  const parent = questions.find((q) => q.key === when.key);
  return parent !== undefined && isDue(questions, parent, answers) && holds(answers, when.key, when.options);
}

export const dueQuestions = (questions: readonly IntakeQuestion[], answers: GivenAnswers): IntakeQuestion[] => questions.filter((q) => isDue(questions, q, answers));

/** The due questions with no stored answer, in order. */
export const openQuestions = (questions: readonly IntakeQuestion[], answers: GivenAnswers): IntakeQuestion[] =>
  dueQuestions(questions, answers).filter((q) => !answers.has(q.key));

/** The junction of the questionnaire (docs/pipeline.md): the first open question, then the summary, until the client approves it. */
export function questionnaireStep(questions: readonly IntakeQuestion[], answers: GivenAnswers, approved: boolean): QuestionnaireStep {
  if (approved) return { kind: 'approved' };
  if (holds(answers, SUMMARY_KEY, ['needs_fix'])) return { kind: 'ask_correction' };
  const [next] = openQuestions(questions, answers);
  return next ? { kind: 'ask', question: next } : { kind: 'summary' };
}

export const stepOf = (state: QuestionnaireState): QuestionnaireStep => questionnaireStep(state.questions, state.answers, state.approved);

/** The question in the words this client is asked it. */
export function questionText(question: IntakeQuestion, answers: GivenAnswers, taxYear: number): string {
  const text = question.textAloneHe && !isMarried(answers) ? question.textAloneHe : question.textHe;
  return text.replaceAll('{{tax_year}}', String(taxYear));
}

/** The question of a key, the summary included. */
export const questionOf = (questions: readonly IntakeQuestion[], key: string): IntakeQuestion | null =>
  key === SUMMARY_KEY ? SUMMARY_QUESTION : (questions.find((q) => q.key === key) ?? null);

const TAP_PREFIX = 'q:';
/** The id a button, a list row or a form carries: it names its own question, so a tap on an old message is still understood. */
export const tapId = (questionKey: string, optionId?: string): string => `${TAP_PREFIX}${questionKey}${optionId === undefined ? '' : `:${optionId}`}`;

/** The question and the option of a tapped id; null when the id is not ours. */
export function readTapId(id: string | null | undefined): { questionKey: string; optionId: string | null } | null {
  const match = /^q:([a-z0-9_]+)(?::([a-z0-9_]+))?$/.exec(id?.trim() ?? '');
  return match ? { questionKey: match[1]!, optionId: match[2] ?? null } : null;
}

/** Whether these options can be the answer of the question: known ids, one for a single choice, "none" only alone. */
export function checkChoice(question: IntakeQuestion, optionIds: readonly string[]): 'ok' | 'empty' | 'unknown' | 'too_many' | 'none_with_others' {
  if (optionIds.some((id) => !question.options.some((o) => o.id === id))) return 'unknown';
  if (optionIds.length === 0) return 'empty';
  if (question.kind === 'one' && optionIds.length > 1) return 'too_many';
  if (optionIds.length > 1 && chosenOptions(question, optionIds).some((o) => o.none)) return 'none_with_others';
  return 'ok';
}

/** The question a follow-up belongs to, when both are shown together; null for a main question and for a question that only depends on the family status. */
export const parentKeyOf = (question: IntakeQuestion): string | null => (question.dueWhen && question.dueWhen.key !== 'marital_status' ? question.dueWhen.key : null);

/** The chosen options in the order of the question. */
export const chosenOptions = (question: IntakeQuestion, optionIds: readonly string[]): IntakeOption[] => question.options.filter((o) => optionIds.includes(o.id));

const plain = (text: string): string =>
  text
    .trim()
    .replace(/[\s‎‏]+/g, ' ')
    .replace(/[.!,]+$/, '')
    .trim();

/** A typed message whose whole text is one of the offered answers: the same as a tap. */
export function matchTyped(question: IntakeQuestion, text: string): string[] | null {
  const typed = plain(text);
  const option = question.options.find((o) => plain(o.labelHe) === typed);
  return option ? [option.id] : null;
}

/** A reply to a numbered question that holds only numbers of its options ("1, 3"); null = not such a reply. */
export function matchNumbers(question: IntakeQuestion, text: string): string[] | null {
  const typed = plain(text);
  if (!/^\d{1,2}(?:[\s,.;+ו-]+\d{1,2})*$/.test(typed)) return null;
  const options = [...new Set((typed.match(/\d+/g) ?? []).map(Number))].map((n) => question.options[n - 1]);
  return options.every((o): o is IntakeOption => o !== undefined) ? question.options.filter((o) => options.includes(o)).map((o) => o.id) : null;
}

/** The answer in readable Hebrew: the chosen options, then the text. */
export function answerTextHe(question: IntakeQuestion, answer: GivenAnswer): string {
  return [chosenOptions(question, answer.optionIds).map((o) => o.labelHe).join(', '), answer.text].filter((part) => part !== '').join(' - ');
}

/** A question whose answer is "no" or "none": the summary leaves it out. */
const isNegative = (question: IntakeQuestion, answer: GivenAnswer): boolean =>
  answer.optionIds.length > 0 && chosenOptions(question, answer.optionIds).every((o) => o.none === true || o.id === 'no') && question.dueWhen?.key !== 'rent_income';

/** The text of a free-text question is cut in the summary only; the stored answer keeps it whole. */
export const SUMMARY_TEXT_MAX = 80;
const shorten = (text: string): string => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length <= SUMMARY_TEXT_MAX ? line : `${line.slice(0, SUMMARY_TEXT_MAX - 1).trimEnd()}…`;
};

/**
 * The summary the client approves: the family status and everything answered
 * "yes". A question with offered answers shows its chosen options only; what
 * was added to such an answer stays in the stored answer and out of the summary
 * (openspec `questionnaire-conversation`, "The client approves a summary").
 */
export function summaryText(questions: readonly IntakeQuestion[], answers: GivenAnswers): string {
  const lines = dueQuestions(questions, answers).flatMap((q) => {
    const answer = answers.get(q.key);
    if (!answer || isNegative(q, answer)) return [];
    // A "yes" that a follow-up text explains is shown by that text.
    if (questions.some((f) => f.kind === 'text' && f.dueWhen?.key === q.key && q.kind === 'one' && answers.has(f.key))) return [];
    const said = answerTextHe(q, { optionIds: answer.optionIds, text: q.kind === 'text' ? shorten(answer.text) : '' });
    const parent = q.kind === 'text' ? questions.find((p) => p.key === q.dueWhen?.key && p.kind === 'one') : undefined;
    return [`- ${(parent ?? q).topicHe}: ${said}`];
  });
  return `${SUMMARY_QUESTION.textHe}\n\n${lines.join('\n')}\n\nלא ציינת נושאים אחרים. הכל נכון?`;
}

/** A document type the approved answers rule out, with the question whose answer says so (null = the questionnaire does not ask about it). */
export interface RuledOutType {
  typeKey: string;
  questionKey: string | null;
}

/**
 * The document types code marks as not required when the client approves the
 * summary (openspec `intake-questions`, "Documents are decided from the
 * answers"): no chosen option calls for them, or no question covers them.
 */
export function ruledOutTypes(questions: readonly IntakeQuestion[], answers: GivenAnswers): RuledOutType[] {
  const due = new Set(dueQuestions(questions, answers).map((q) => q.key));
  const ruledOut = Object.entries(TYPE_WANTED_BY).flatMap(([typeKey, wantedBy]): RuledOutType[] => {
    if (Object.entries(wantedBy).some(([key, options]) => due.has(key) && holds(answers, key, options))) return [];
    const keys = Object.keys(wantedBy);
    // A question that was not asked has no answer to show: the one that closed it has.
    const reason = keys.find((key) => due.has(key)) ?? questions.find((q) => q.key === keys[0])?.dueWhen?.key ?? null;
    return [{ typeKey, questionKey: reason }];
  });
  return [...ruledOut, ...TYPES_NOT_ASKED.map((typeKey) => ({ typeKey, questionKey: null }))];
}

/** A reply the planner writes before the next question: one or two short sentences. */
export const REPLY_MAX = 300;
/** WhatsApp's limit for a message with buttons, a list or a form: a longer text is sent as the numbered text. */
export const CONTROL_BODY_MAX = 1024;
/** Twilio's limit for a plain WhatsApp text. */
export const TEXT_BODY_MAX = 1600;

/** A text with its offered answers numbered under it: what is sent when no form or control can be used. */
export function numberedText(body: string, offered: readonly { label: string }[], several: boolean): string {
  const hint = several ? 'אפשר לענות במספרים, למשל: 1, 3 - או במילים.' : 'אפשר לענות במספר או במילים.';
  return `${body}\n\n${offered.map((o, i) => `${i + 1}. ${o.label}`).join('\n')}\n\n${hint}`;
}

/**
 * How long the reply before the due message may be. A long summary leaves less
 * room than REPLY_MAX: with the reply it must still fit a plain text, its two
 * answers numbered under it (openspec `questionnaire-conversation`, "Each
 * question carries the fitting answer control").
 */
export function replyMax(state: QuestionnaireState): number {
  if (stepOf(state).kind !== 'summary') return REPLY_MAX;
  const offered = SUMMARY_QUESTION.options.map((o) => ({ label: o.labelHe }));
  const whole = numberedText(summaryText(state.questions, state.answers), offered, false).length;
  return Math.max(0, Math.min(REPLY_MAX, TEXT_BODY_MAX - whole - 2));
}

/** A client's message, as far as it may be an answer code can read without a model. */
export interface ReplyToRead {
  /** The id of a tapped button or list row. */
  tappedId: string | null;
  form: { token: string | null; formKey: string | null; optionIds: readonly string[] } | null;
  body: string;
  /** The questionnaire message that was the last thing the client got, or null. `numbered` = its options were numbered in the text. */
  last: { questionKey: string; numbered: boolean } | null;
}

/**
 * What code understood: an answer, or a form that has to be asked again
 * (`conflict` = "none" marked with another option, `empty` = no known option).
 * Null = not a tap: the planner reads the message.
 */
export type ReadReply = { kind: 'answer'; question: IntakeQuestion; optionIds: string[] } | { kind: 'ask_again'; question: IntakeQuestion; why: 'conflict' | 'empty' };

/** read_reply — a tap, a form, a typed answer that equals an offered one, or the numbers of a numbered question. */
export function readReply(questions: readonly IntakeQuestion[], reply: ReplyToRead): ReadReply | null {
  if (reply.form) return readForm(questions, reply.form, reply.last);
  const tap = readTapId(reply.tappedId);
  if (tap) {
    const question = questionOf(questions, tap.questionKey);
    return question && tap.optionId ? readChoice(question, [tap.optionId]) : null;
  }
  const question = reply.last ? questionOf(questions, reply.last.questionKey) : null;
  if (!question) return null;
  const typed = matchTyped(question, reply.body) ?? (reply.last!.numbered ? matchNumbers(question, reply.body) : null);
  return typed ? readChoice(question, typed) : null;
}

/**
 * What a tap or a form says in Hebrew, for a message code does not store an
 * answer from: the question it names and its known options. Null = it names no
 * question, or none of its options is known.
 */
export function chosenHe(questions: readonly IntakeQuestion[], reply: Pick<ReplyToRead, 'tappedId' | 'form'>): { question: IntakeQuestion; textHe: string } | null {
  const tap = readTapId(reply.form ? reply.form.token : reply.tappedId);
  const question = tap ? questionOf(questions, tap.questionKey) : null;
  if (!tap || !question) return null;
  const ids = reply.form ? reply.form.optionIds : tap.optionId ? [tap.optionId] : [];
  const textHe = answerTextHe(question, { optionIds: question.options.map((o) => o.id).filter((id) => ids.includes(id)), text: '' });
  return textHe === '' ? null : { question, textHe };
}

/** The question of a form: the one its token names, else the last question sent when it uses this form. Unknown option ids are dropped. */
function readForm(questions: readonly IntakeQuestion[], form: NonNullable<ReplyToRead['form']>, last: ReplyToRead['last']): ReadReply | null {
  const named = readTapId(form.token);
  const question = questionOf(questions, named?.questionKey ?? last?.questionKey ?? '');
  if (!question || question.kind !== 'several' || (form.formKey !== null && question.formKey !== form.formKey)) return null;
  const known = question.options.map((o) => o.id).filter((id) => form.optionIds.includes(id));
  return readChoice(question, known) ?? { kind: 'ask_again', question, why: 'empty' };
}

function readChoice(question: IntakeQuestion, optionIds: string[]): ReadReply | null {
  const fault = checkChoice(question, optionIds);
  if (fault === 'ok') return { kind: 'answer', question, optionIds };
  return fault === 'none_with_others' ? { kind: 'ask_again', question, why: 'conflict' } : null;
}
