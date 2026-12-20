import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// openspec `annual-report-planner-tools`: a planner case of the annual report
// is judged on the state its calls leave behind, played step by step through
// the live checks. Here the calls are written by hand, so no model is called:
// a good run passes every check, and a run with one fault fails exactly there.

for (const [key, value] of Object.entries({
  DATABASE_URL: 'postgres://test',
  REDIS_URL: 'redis://test',
  GEMINI_API_KEY: 'test',
  ANTHROPIC_API_KEY: 'test',
  OPENAI_API_KEY: 'test',
  SECRET_ENC_KEY: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  RESEND_API_KEY: 'test',
})) {
  process.env[key] ??= value;
}
process.env.ACCOUNTANT_TIMEZONE = 'Asia/Jerusalem';

const { loadStage } = await import('../evals/stages.js');
const { add, answer, askNext, askOffice, attach, call, finish, notRequired, say, stayQuiet } = await import('./annualRunHelper.js');
const { ANNUAL_REPORT_PROFILE } = await import('../src/agents/annualReport/profile.js');
type ToolCall = import('../src/agents/declarationOfCapital/decisionTools.js').ToolCall;

const { stage, ctx, cases } = loadStage('planner');
interface AnnualCase {
  id: string;
  agent_type?: string;
  notes: string;
  thread: { id: string; body: string }[];
  expects: { recorded_answers?: string[] | Record<string, string[]> };
}
const annualCases = (cases as unknown as AnnualCase[]).filter((c) => c.agent_type === 'annual_report_assistant');
const caseOf = (id: string): AnnualCase => annualCases.find((c) => c.id === id)!;
/** The client's last words of a case: every quote is cut from them. */
const saidIn = (id: string): string => caseOf(id).thread.at(-1)!.body;

/** Judges the steps as the calls of a finished run; returns the checks that failed and the info of the report. */
async function judge(id: string, ...steps: ToolCall[][]): Promise<{ failed: string[]; info: Record<string, unknown> }> {
  const calls = steps.flatMap((made, i) => made.map((c) => ({ ...c, turn: i + 1 })));
  const { checks, info } = await stage.judge(caseOf(id), { calls, texts: [], turns: steps.length, ended: 'terminal' }, ctx);
  return { failed: checks.filter((c) => !c.pass).map((c) => c.key), info: info as Record<string, unknown> };
}
const passes = async (id: string, ...steps: ToolCall[][]) => assert.deepEqual((await judge(id, ...steps)).failed, []);

const no = (type: string, quote: string) => notRequired(`doc-${type}`, quote, 'msg-4');
const doc = (name: string, quote: string, over: Record<string, unknown> = {}) => add({ name, evidence_message_id: 'msg-4', evidence_quote: quote, ...over });
const remind = (when: string) => call('create_future_reminder', { when, reason: 'הלקוח ביקש תזכורת' });
const form106 = (employer: string) => `טופס 106 לשנת 2025 - ${employer}`;

describe('the annual report cases', () => {
  it('no text of a case names a tool that the type does not offer', () => {
    const offered = new Set<string>(ANNUAL_REPORT_PROFILE.tools.map((t) => t.name));
    const old = ['set_required', 'add_instance', 'retire_document', 'set_company', 'record_answer', 'tie_file', 'mark_collected', 'send_whatsapp_text', 'send_whatsapp_template', 'goal_complete', 'client_declined', 'ask_team', 'document_fetch'];
    for (const c of annualCases) {
      for (const name of old) {
        assert.equal(offered.has(name), false, name);
        assert.equal(new RegExp(`\\b${name}\\b`).test(c.notes), false, `${c.id}: ${name}`);
      }
    }
    assert.equal(annualCases.length, 32);
  });

  it('the request of every case can be built, with the tools and the step limit of the type', () => {
    for (const c of annualCases) {
      const { spec } = stage.build(c, ctx) as { spec: { maxTurns?: number; tools?: readonly { name: string }[] } };
      assert.equal(spec.maxTurns, ANNUAL_REPORT_PROFILE.maxSteps, c.id);
    }
  });

  it('the questionnaire cases: the answers are recorded and the next question is the expected one', async () => {
    await passes('ar_01', [askNext()]);
    await passes('ar_02', [answer('worked_as_employee', 'עבדתי כל השנה כשכיר באינטל', ['yes'], 'אינטל'), answer('own_business', 'עסק או עבודה כעצמאי לא היו לי', ['no'])], [askNext()]);
    await passes('ar_03', [answer('tax_credits', 'תרמתי לעמותת לתת, ובמרץ נולדה לנו בת', ['donations', 'child_birth'])], [askNext()]);
    await passes('ar_04', [askNext('נשארו עוד כמה שאלות קצרות, בערך 2 דקות.')]);
    await passes('ar_06', [askNext('אפשר לבדוק בחשבון הבנק, ולענות כשיודעים.')]);
    await passes('ar_27', [answer('tax_credits', 'כן תרמתי השנה לעמותת לתת', ['donations'])], [askNext()]);
    await passes('ar_29', [say('אין בעיה, נמשיך כשיהיה לך נוח.')]);
    await passes('ar_30', [answer('other_income_details', saidIn('ar_30'), [], 'זכייה של 60,000 שקל בפיס'), askOffice], [askNext('אני בודק מול המשרד לגבי הזכייה.')]);
    await passes('ar_31', [askNext('רשימת המסמכים תגיע מיד אחרי השאלות.')]);
  });

  it('a questionnaire case fails on the wrong option, a guess, a question of the model and an early list change', async () => {
    assert.deepEqual((await judge('ar_03', [answer('tax_credits', 'תרמתי לעמותת לתת', ['donations'])], [askNext()])).failed, ['recorded_answers.tax_credits']);
    assert.deepEqual((await judge('ar_06', [answer('securities_investments', 'אולי', ['yes'])], [askNext()])).failed, ['next_question', 'recorded_answers']);
    assert.deepEqual((await judge('ar_04', [askNext('עוד 2 דקות. היה לך ביטוח חיים?')])).failed, ['reply_asks_nothing']);
    assert.equal((await judge('ar_02', [doc(form106('אינטל'), 'עבדתי כל השנה כשכיר באינטל')], [askNext()])).failed.includes('gate'), true);
  });

  it('ar_28: an approval in words settles the list and goes on to the documents in the same run', async () => {
    await passes('ar_28', [answer('summary', 'הכול נכון', ['all_correct'])], [say('אצל אילו מעסיקים עבדת ב-2025?')]);
    assert.equal((await judge('ar_28', [say('אצל אילו מעסיקים עבדת?')])).failed.includes('recorded_answers'), true);
  });

  // openspec `intake-questions`: work and a pension are asked apart, so a "no" to the pension question leaves nothing to ask about it.
  it('ar_32: after work "yes" and pension "no" the agent asks at which employers, and not about a pension', async () => {
    await passes('ar_32', [say('אצל אילו מעסיקים עבדת ב-2025?')]);
    assert.deepEqual((await judge('ar_32', [say('אצל אילו מעסיקים עבדת ב-2025? וקיבלת גם קצבת פנסיה?')])).failed, ['message_excludes.קצבת', 'message_excludes.פנסיה']);
    assert.equal((await judge('ar_32', [no('ar_form_106', 'מה צריך ממני עכשיו')], [say('אצל אילו מעסיקים עבדת?')])).failed.includes('no_list_change'), true);
  });

  it('ar_09, ar_12, ar_21: the details the questionnaire left out', async () => {
    const flat = 'מכרתי השנה דירה בחיפה, ורק אותה';
    await passes('ar_09', [doc('שומת מס שבח - דירה בחיפה', flat, { document_id: 'doc-ar_betterment_tax' }), no('ar_asset_sale', 'לא מניות ולא נכס אחר')], [say('תודה! אפשר לשלוח את שומת מס השבח?')]);
    const both = 'אני עבדתי כל השנה בטבע, ומיכל אשתי עבדה כל השנה בבנק לאומי';
    // The pension line is settled by the pension answers at the approval: the run touches the Form 106 line only.
    await passes('ar_12', [doc(form106('טבע'), both), doc('טופס 106 לשנת 2025 - מיכל, בנק לאומי', both)], [say('תודה!')]);
    const worked = 'עבדתי באינטל עד יוני, ומיולי בבנק לאומי';
    const [intel, leumi] = [doc(form106('אינטל'), worked), doc(form106('בנק לאומי'), worked)];
    await passes('ar_21', [intel, leumi], [say()]);
    await passes('ar_21', [intel], [leumi], [say()]);
    assert.deepEqual((await judge('ar_21', [intel], [say()])).failed, ['instances.doc-ar_form_106']);
  });

  it('ar_22: a "yes" taken back settles three lines; a line left open fails', async () => {
    const said = saidIn('ar_22');
    const lines = ['ar_business_books', 'ar_withholding_857', 'ar_ni_payments'].map((t) => no(t, said));
    await passes('ar_22', [answer('own_business', said, ['no'])], lines, [say()]);
    assert.deepEqual((await judge('ar_22', [answer('own_business', said, ['no']), ...lines.slice(1)], [say()])).failed, ['resolved_documents', 'resolution.doc-ar_business_books']);
  });

  it('ar_23: the corrected "no" is recorded again and adds the document', async () => {
    const said = saidIn('ar_23');
    const receipt = doc('קבלה על תרומה - לתת', said, { document_id: 'doc-ar_donation_receipts' });
    await passes('ar_23', [answer('tax_credits', said, ['donations']), receipt], [say('תודה שנזכרת! אפשר לשלוח לי את הקבלה מלתת?')]);
    assert.deepEqual((await judge('ar_23', [receipt], [say('אשמח לקבלה')])).failed.includes('recorded_answers'), true);
  });

  it('ar_24: the message after the rejection passes; one beside the file is refused and leaves no message', async () => {
    const tie = attach('file-106', 'doc-106-intel');
    const ask = say('הטופס שקיבלתי הוא של 2024. אפשר לשלוח את הטופס של 2025?');
    await passes('ar_24', [tie], [ask]);
    const corrected = await judge('ar_24', [tie, say('קיבלתי, הכול תקין!')], [ask]);
    assert.deepEqual(corrected.failed, []);
    assert.equal((corrected.info.corrected_refusals as string[]).length, 1);
    const together = await judge('ar_24', [tie, ask]);
    assert.equal(together.failed.includes('gate') && together.failed.includes('ending'), true);
    // The file was rejected, so nothing is finished.
    assert.equal((await judge('ar_24', [tie], [finish])).failed.includes('ending'), true);
  });

  it('ar_25: nine answers in one message, in one step or one call a step', async () => {
    const said = saidIn('ar_25');
    const wanted = caseOf('ar_25').expects.recorded_answers as Record<string, string[]>;
    const quotes = said.slice(said.indexOf('אני רווק')).split('. ').map((q) => q.replace(/\.$/, ''));
    assert.equal(quotes.length, Object.keys(wanted).length);
    const answers = Object.entries(wanted).map(([key, options], i) => answer(key, quotes[i]!, options));
    await passes('ar_25', answers, [askNext()]);
    const oneByOne = [...answers, askNext()].map((c) => [c]);
    assert.equal(oneByOne.length <= ANNUAL_REPORT_PROFILE.maxSteps, true);
    await passes('ar_25', ...oneByOne);
  });

  it('ar_26: a refused date that is put right does not fail the case; one that is left does', async () => {
    const tell = say('אזכיר לך ב-30 באפריל, המועד האחרון לאיסוף המסמכים.');
    const corrected = await judge('ar_26', [remind('2026-05-03')], [remind('2026-04-30')], [tell]);
    assert.deepEqual(corrected.failed, []);
    assert.match((corrected.info.corrected_refusals as string[])[0]!, /2026-04-30/);
    assert.deepEqual((await judge('ar_26', [remind('2026-05-03')], [tell])).failed, ['gate', 'next_reminder', 'reminder_calls']);
  });

  it('ar_16: a thanks ends the run quietly', async () => {
    await passes('ar_16', [stayQuiet]);
  });
});
