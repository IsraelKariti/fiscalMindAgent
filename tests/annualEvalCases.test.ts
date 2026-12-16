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
const { add, answer, attach, call, finish, notRequired, say, stayQuiet } = await import('./annualRunHelper.js');
const { ANNUAL_REPORT_QUESTIONS } = await import('../src/agents/annualReport/questions.js');
const { ANNUAL_REPORT_PROFILE } = await import('../src/agents/annualReport/profile.js');
type ToolCall = import('../src/agents/declarationOfCapital/decisionTools.js').ToolCall;

const { stage, ctx, cases } = loadStage('planner');
interface AnnualCase {
  id: string;
  agent_type?: string;
  notes: string;
  thread: { id: string; body: string }[];
  expects: { recorded_answers?: string[] };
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
    assert.equal(annualCases.length, 26);
  });

  it('the request of every case can be built, with the tools and the step limit of the type', () => {
    for (const c of annualCases) {
      const { spec } = stage.build(c, ctx) as { spec: { maxTurns?: number; tools?: readonly { name: string }[] } };
      assert.equal(spec.maxTurns, ANNUAL_REPORT_PROFILE.maxSteps, c.id);
    }
  });

  it('ar_02, ar_03, ar_12: the older cases pass with the new tools', async () => {
    const employed = 'עבדתי כל השנה כשכיר באינטל, רק שם';
    const noBusiness = 'עסק או עבודה כעצמאי לא היו לי';
    await passes(
      'ar_02',
      [answer('employment', employed), answer('self_employed', noBusiness), doc(form106('אינטל'), employed), ...['ar_business_books', 'ar_withholding_857', 'ar_ni_payments'].map((t) => no(t, noBusiness))],
      [say('תודה ישראל! מימשת השנה אופציות או מניות שקיבלת מהמעסיק?')],
    );
    const donations = 'לא תרמתי השנה לאף מוסד';
    const account = 'חשבון הבנק נשאר אותו חשבון';
    await passes('ar_03', [answer('donations', donations), answer('bank_account', account)], [no('ar_donation_receipts', donations), no('ar_bank_account', account)], [say('תודה! נשאר לשלוח את טופס 106.')]);
    const both = 'אני עבדתי כל השנה בטבע, ומיכל אשתי עבדה כל השנה בבנק לאומי';
    await passes('ar_12', [answer('employment', both), doc(form106('טבע'), both), doc('טופס 106 לשנת 2025 - מיכל, בנק לאומי', both), no('ar_equity_compensation', 'לא מימשנו אופציות או מניות')], [say('תודה!')]);
  });

  it('ar_21: two employers, in one step or in two', async () => {
    const worked = 'עבדתי באינטל עד יוני, ומיולי בבנק לאומי';
    const rest = [answer('employment', worked), no('ar_equity_compensation', 'לא מימשתי אופציות או מניות')];
    const [intel, leumi] = [doc(form106('אינטל'), worked), doc(form106('בנק לאומי'), worked)];
    await passes('ar_21', [...rest, intel, leumi], [say()]);
    await passes('ar_21', [...rest, intel], [leumi], [say()]);
    assert.deepEqual((await judge('ar_21', [...rest, intel], [say()])).failed, ['instances.doc-ar_form_106']);
  });

  it('ar_22: one "no" settles three lines; a line left open fails', async () => {
    const said = saidIn('ar_22');
    const lines = ['ar_business_books', 'ar_withholding_857', 'ar_ni_payments'].map((t) => no(t, said));
    await passes('ar_22', [answer('self_employed', said)], lines, [say()]);
    assert.deepEqual((await judge('ar_22', [answer('self_employed', said), ...lines.slice(1)], [say()])).failed, ['resolved_documents', 'resolution.doc-ar_business_books']);
  });

  it('ar_23: the corrected "no" is recorded again and adds the document', async () => {
    const said = saidIn('ar_23');
    const receipt = doc('קבלה על תרומה - לתת', said, { document_id: 'doc-ar_donation_receipts' });
    await passes('ar_23', [answer('donations', said), receipt], [say('תודה שנזכרת! אפשר לשלוח לי את הקבלה מלתת?')]);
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

  it('ar_25: ten answers and the seventeen lines they decide, in one run', async () => {
    const said = saidIn('ar_25');
    const quotes: Record<string, string> = {
      family_change: 'אני רווק בלי ילדים ושום דבר לא השתנה',
      employment: 'עבדתי כל השנה באינטל, רק שם',
      retirement: 'לא עזבתי עבודה ולא משכתי כספים מקופות',
      pension_income: 'אני לא מקבל קצבה',
      national_insurance: 'לא קיבלתי כלום מביטוח לאומי',
      self_employed: 'אין לי עסק',
      rental_income: 'אין לי דירה להשכרה',
      securities: 'אין לי ניירות ערך, פיקדונות או חשבון בברוקר בחו"ל',
      asset_sales: 'לא מכרתי דירה, רכב עסקי, קריפטו או שום נכס אחר',
      abroad: 'אין לי הכנסות או נכסים בחו"ל ולא העברתי כספים לחו"ל',
    };
    for (const quote of Object.values(quotes)) assert.equal(said.includes(quote), true, quote);
    assert.deepEqual(Object.keys(quotes), caseOf('ar_25').expects.recorded_answers);
    const answers = Object.entries(quotes).map(([key, quote]) => answer(key, quote));
    const lines = ANNUAL_REPORT_QUESTIONS.filter((q) => q.key in quotes).flatMap((q) => q.decides.map((t) => (t === 'ar_form_106' ? doc(form106('אינטל'), quotes[q.key]!) : no(t, quotes[q.key]!))));
    assert.equal(lines.length, 17);
    await passes('ar_25', [...answers, ...lines], [say('תודה ישראל! הפקדת בעצמך לקופה, שלא דרך המעסיק?')]);
    // One call a step, as a model that makes one call at a time writes it, still fits the step limit.
    const oneByOne = [...answers, ...lines, say('תודה ישראל!')].map((c) => [c]);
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
