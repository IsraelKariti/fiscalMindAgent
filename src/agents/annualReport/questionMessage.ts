import type { ClientRow, OfferedOption } from '../../db/types.js';
import { readTaxAdvisor } from '../declarationOfCapital/taxAdvisor.js';
import type { IntakeQuestion } from '../shared/collectorProfileTypes.js';
import { CORRECTION_KEY, CORRECTION_TEXT, questionText, stepOf, summaryText, SUMMARY_QUESTION, tapId, type QuestionnaireState } from './questionnaire.js';

/**
 * What the questionnaire sends next, as a WhatsApp message (openspec
 * `questionnaire-conversation`, "Each question carries the fitting answer
 * control"), pure: two options are buttons, four are a list, several answers
 * are a form, a question for the client's own words is a plain text. Where a
 * control cannot be used the options are numbered in the text.
 */

export type QuestionContentKind = 'two_buttons' | 'list_of_four' | 'form';
/** The reusable Twilio contents, by kind (table wa_question_contents). */
export type QuestionContents = Partial<Record<QuestionContentKind, string>>;

export interface QuestionMessage {
  /** The question asked, `summary`, or `correction`. */
  questionKey: string;
  /** The text the client reads. */
  body: string;
  /** The answers offered; null when the client answers in their own words. */
  offered: OfferedOption[] | null;
  /** The Twilio content with its variables; null for a plain text. */
  control: { kind: QuestionContentKind; contentSid: string; variables: string[] } | null;
}

/** The text of the button that opens a list. */
const LIST_BUTTON = 'בחירת תשובה';

/** The question with its options numbered: what is sent when no form or control can be used. */
export function numberedText(body: string, offered: readonly OfferedOption[], several: boolean): string {
  const hint = several ? 'אפשר לענות במספרים, למשל: 1, 3 - או במילים.' : 'אפשר לענות במספר או במילים.';
  return `${body}\n\n${offered.map((o, i) => `${i + 1}. ${o.label}`).join('\n')}\n\n${hint}`;
}

/** The message that is due now; null once the summary is approved. `forms` = the form ids that may be used, by form key. */
export function questionMessage(
  state: QuestionnaireState,
  opts: { taxYear: number; reply?: string; contents: QuestionContents; forms: ReadonlyMap<string, string> },
): QuestionMessage | null {
  const step = stepOf(state);
  const withReply = (text: string): string => (opts.reply ? `${opts.reply}\n\n${text}` : text);
  switch (step.kind) {
    case 'approved':
      return null;
    case 'ask_correction':
      return { questionKey: CORRECTION_KEY, body: withReply(CORRECTION_TEXT), offered: null, control: null };
    case 'summary':
      return askWith(SUMMARY_QUESTION, withReply(summaryText(state.questions, state.answers)), opts);
    case 'ask':
      return askWith(step.question, withReply(questionText(step.question, state.answers, opts.taxYear)), opts);
  }
}

function askWith(question: IntakeQuestion, body: string, opts: { contents: QuestionContents; forms: ReadonlyMap<string, string> }): QuestionMessage {
  const { key } = question;
  if (question.kind === 'text') return { questionKey: key, body, offered: null, control: null };
  const offered = question.options.map((o) => ({ id: o.id, label: o.labelHe }));
  const several = question.kind === 'several';
  const options = offered.flatMap((o) => [o.label, tapId(key, o.id)]);
  const control = (kind: QuestionContentKind, variables: string[]): QuestionMessage['control'] => {
    const contentSid = opts.contents[kind];
    return contentSid ? { kind, contentSid, variables } : null;
  };
  const flowId = question.formKey ? opts.forms.get(question.formKey) : undefined;
  const chosen = several
    ? flowId
      ? control('form', [body, flowId, tapId(key)])
      : null
    : offered.length === 2
      ? control('two_buttons', [body, ...options])
      : offered.length === 4
        ? control('list_of_four', [body, LIST_BUTTON, ...options])
        : null;
  return { questionKey: key, body: chosen ? body : numberedText(body, offered, several), offered, control: chosen };
}

/** The fixed thank-you, with the advisor's details monday holds; a missing detail is left out. Pure. */
export function thankYouText(client: Pick<ClientRow, 'agent_fields'>): string {
  const sentences = ['תודה רבה, קיבלנו את התשובות. בהמשך נשלח לך רשימה של המסמכים שנצטרך לדוח.'];
  const advisor = readTaxAdvisor(client.agent_fields ?? {});
  if (advisor?.name.trim()) {
    sentences.push(`יועצת המס שמטפלת בדוח שלך היא ${advisor.name.trim()}.`);
    const ways = [advisor.email?.trim() ? `במייל ${advisor.email.trim()}` : null, advisor.phone?.trim() ? `בוואטסאפ ${advisor.phone.trim()}` : null].filter((way) => way !== null);
    if (ways.length > 0) sentences.push(`אפשר לפנות אליה ${ways.join(' או ')}.`);
  }
  return sentences.join(' ');
}
