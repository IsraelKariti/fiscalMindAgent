import { createHash } from 'node:crypto';
import type { IntakeQuestion } from '../shared/collectorProfileTypes.js';

/**
 * The WhatsApp forms of the questions that take several answers (openspec
 * `whatsapp-question-forms`), pure. A form is made by hand in WhatsApp Manager
 * from the definition built here, and its id is entered on the admin page. The
 * definition follows the question list, so its hash tells whether a registered
 * form still offers exactly the options the code knows.
 */

/** The version Meta recommends for a new form (its changelog, read 2026-12-16). */
const FLOW_JSON_VERSION = '7.3';
/** The form's only screen; the Twilio content `questionnaire_form` opens it by this id. */
export const FORM_SCREEN_ID = 'CHOICES';

/** The form keys of the list, each once, in the order of the questions. */
export const formKeysOf = (questions: readonly IntakeQuestion[]): string[] => [...new Set(questions.flatMap((q) => (q.formKey ? [q.formKey] : [])))];

/** The definition to paste in WhatsApp Manager, or null for an unknown form. */
export function questionFormDefinition(questions: readonly IntakeQuestion[], formKey: string): Record<string, unknown> | null {
  const question = questions.find((q) => q.formKey === formKey);
  if (!question) return null;
  return {
    version: FLOW_JSON_VERSION,
    screens: [
      {
        id: FORM_SCREEN_ID,
        title: 'בחירת תשובות',
        terminal: true,
        success: true,
        data: {},
        layout: {
          type: 'SingleColumnLayout',
          children: [
            {
              type: 'CheckboxGroup',
              name: 'choices',
              label: 'אפשר לסמן כמה תשובות',
              required: true,
              'data-source': question.options.map((o) => ({ id: o.id, title: o.labelHe })),
            },
            // The form's key comes back with the choices: the reply names its form even when the token is missing.
            { type: 'Footer', label: 'שליחה', 'on-click-action': { name: 'complete', payload: { form: formKey, choices: '${form.choices}' } } },
          ],
        },
      },
    ],
  };
}

/** What a registered form is compared by. */
export function questionFormHash(questions: readonly IntakeQuestion[], formKey: string): string | null {
  const definition = questionFormDefinition(questions, formKey);
  return definition ? createHash('sha256').update(JSON.stringify(definition)).digest('hex').slice(0, 16) : null;
}

/** The ids of the registered forms that still match the code, by form key. An out-of-date form is left out: its question goes out as a numbered text. */
export function currentForms(questions: readonly IntakeQuestion[], registered: readonly { form_key: string; flow_id: string; definition_hash: string }[]): Map<string, string> {
  return new Map(registered.filter((f) => f.definition_hash === questionFormHash(questions, f.form_key)).map((f) => [f.form_key, f.flow_id]));
}

/** A WhatsApp Business Account in use; `owner` = the accountant it belongs to, null = the platform's own. */
export interface FormsAccount {
  wabaId: string;
  owner: string | null;
}

/** One form as the admin's forms tab shows it. */
export interface QuestionFormView {
  formKey: string;
  /** The questions that open this form, as the client reads them (the tax year is a placeholder). */
  questions: string[];
  options: string[];
  /** The definition to paste in WhatsApp Manager, as text. */
  definition: string;
  /** One entry per account: the registered id, and whether the published form still offers the options the code knows. */
  accounts: (FormsAccount & { flowId: string | null; upToDate: boolean })[];
}

/** Every form of the list with its state under each account. Pure. */
export function questionFormsView(
  questions: readonly IntakeQuestion[],
  accounts: readonly FormsAccount[],
  registered: readonly { waba_id: string; form_key: string; flow_id: string; definition_hash: string }[],
): { forms: QuestionFormView[] } {
  return {
    forms: formKeysOf(questions).map((formKey) => {
      const users = questions.filter((q) => q.formKey === formKey);
      return {
        formKey,
        questions: users.map((q) => q.textHe),
        options: users[0]!.options.map((o) => o.labelHe),
        definition: JSON.stringify(questionFormDefinition(questions, formKey), null, 2),
        accounts: accounts.map((account) => {
          const row = registered.find((r) => r.waba_id === account.wabaId && r.form_key === formKey);
          return { ...account, flowId: row?.flow_id ?? null, upToDate: row?.definition_hash === questionFormHash(questions, formKey) };
        }),
      };
    }),
  };
}
