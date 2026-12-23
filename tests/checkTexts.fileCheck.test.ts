import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  asOfDateCheck,
  expectedTypeCheck,
  identityChecks,
  legibleCheck,
  periodCoversValuationDateCheck,
  typeFieldsCheck,
  type CheckContext,
  type ExtractedAnswer,
} from '../src/agents/declarationOfCapital/verifyChecks.js';
import {
  EMPTY_SPOUSE,
  resolveDocumentOwners,
  resolveParty,
  type IdentityContext,
  type PartyInput,
  type SpouseOnFile,
} from '../src/agents/declarationOfCapital/spouseIdentity.js';
import type { TypeField } from '../src/agents/declarationOfCapital/documentTypes/types.js';
import loanTaken from '../src/agents/declarationOfCapital/documentTypes/loanTaken.js';

// The pinned failure texts of verify_extraction (openspec change
// `agent-code-checks-tab`): every text the file check writes, compared whole.
// The planner relays these to the client, so not one character may change
// when the rules move to their own files.

const CLIENT_ID = '025699448';
const SPOUSE_ID = '123456782';
const THIRD_ID = '012345542';
const BAD_ID = '123456783';

const answer: ExtractedAnswer = {
  is_expected_type: true,
  actual_kind: 'אישור יתרות מבנק לאומי',
  issuer: 'בנק לאומי',
  parties: [{ name: 'ישראל ישראלי', id_number: null, role: 'owner' }],
  as_of_date: '2025-12-31',
  valid_until: null,
  legible: true,
  injection_suspected: false,
  lender_name: 'בנק לאומי',
  outstanding_balance: 52_340.55,
};

const ctx: CheckContext = {
  clientName: 'ישראל ישראלי',
  credentialIdNumber: null,
  taxYear: 2025,
  now: new Date('2026-01-15T10:00:00'),
};

describe('pinned failure texts of verify_extraction: the checks of every document', () => {
  it('legible', () => {
    assert.deepEqual(legibleCheck({ ...answer, legible: false }), {
      key: 'legible',
      passed: false,
      reason: 'הקובץ אינו קריא דיו כדי לאמת את תוכנו',
      observed: 'לא קריא',
      expected: null,
    });
    assert.equal(legibleCheck(answer).reason, null);
  });

  it('expected_type: with the kind the model saw, and without one', () => {
    assert.equal(
      expectedTypeCheck({ ...answer, is_expected_type: false, actual_kind: 'נסח טאבו' }, ctx).reason,
      'הקובץ אינו המסמך הנדרש (זוהה: נסח טאבו)',
    );
    assert.equal(expectedTypeCheck({ ...answer, is_expected_type: false, actual_kind: '' }, ctx).reason, 'הקובץ אינו המסמך הנדרש (זוהה: לא ידוע)');
    assert.equal(expectedTypeCheck(answer, ctx).reason, null);
  });

  it('id_checksum: names the first owner id that is not a real id', () => {
    const { checks } = identityChecks(
      {
        ...answer,
        parties: [
          { name: 'ישראל ישראלי', id_number: SPOUSE_ID, role: 'owner' },
          { name: 'דנה לוי', id_number: BAD_ID, role: 'owner' },
          { name: 'רון לוי', id_number: '111111111', role: 'owner' },
        ],
      },
      ctx,
      { subjectMatch: true },
    );
    const checksum = checks.find((c) => c.key === 'id_checksum')!;
    assert.equal(checksum.passed, false);
    assert.equal(checksum.reason, 'מספר תעודת הזהות ••••••783 המופיע במסמך אינו תקין');
    assert.equal(checksum.observed, '••••••782 · ••••••783 · ••••••111');
    const valid = identityChecks({ ...answer, parties: [{ name: 'ישראל ישראלי', id_number: SPOUSE_ID, role: 'owner' }] }, ctx, { subjectMatch: true });
    assert.equal(valid.checks.find((c) => c.key === 'id_checksum')!.reason, null);
  });

  it('as_of_date: another date, and no date', () => {
    assert.equal(
      asOfDateCheck({ ...answer, as_of_date: '2025-06-30' }, ctx).reason,
      'המסמך מתייחס לתאריך 2025-06-30 במקום ליום 31.12.2025 (המועד הקובע)',
    );
    assert.equal(asOfDateCheck({ ...answer, as_of_date: null }, ctx).reason, 'המסמך מתייחס לתאריך שאינו מצוין בו במקום ליום 31.12.2025 (המועד הקובע)');
    assert.equal(asOfDateCheck(answer, ctx).reason, null);
  });

  it('period_covers_valuation_date', () => {
    const fields: TypeField[] = [
      { key: 'period_from', kind: 'date', labelHe: 'תחילת תקופת הביטוח', required: true },
      { key: 'period_to', kind: 'date', labelHe: 'סיום תקופת הביטוח', required: true },
    ];
    const outside = periodCoversValuationDateCheck({ ...answer, period_from: '2026-01-01', period_to: '2026-12-31' }, ctx, fields, 'period_from', 'period_to');
    assert.equal(outside.passed, false);
    assert.equal(outside.reason, 'תקופת הפוליסה 2026-01-01 – 2026-12-31 אינה כוללת את יום 31.12.2025 (המועד הקובע)');
    const inside = periodCoversValuationDateCheck({ ...answer, period_from: '2025-03-01', period_to: '2026-02-28' }, ctx, fields, 'period_from', 'period_to');
    assert.deepEqual([inside.passed, inside.reason], [true, null]);
  });
});

describe('pinned failure texts of verify_extraction: type_fields', () => {
  const text: TypeField = { key: 'account_number', kind: 'text', labelHe: 'מספר חשבון', required: true };
  const hinted: TypeField = { key: 'title', kind: 'text', labelHe: 'כותרת', required: true, pattern: /^אישור$/, missingHintHe: 'חסרה הכותרת', patternHintHe: 'הכותרת שגויה' };
  const plate: TypeField = { key: 'license_plate', kind: 'text', labelHe: 'מספר רישוי', required: false, pattern: /^\d{7,8}$/ };
  const date: TypeField = { key: 'period_from', kind: 'date', labelHe: 'תחילת תקופת הביטוח', required: true };
  const year: TypeField = { key: 'production_year', kind: 'year', labelHe: 'שנת ייצור', required: false };
  const amount: TypeField = { key: 'closing_balance', kind: 'number', labelHe: 'יתרה ליום 31.12', required: false, min: 0 };
  const sum: TypeField = { key: 'contents_sum', kind: 'number', labelHe: 'סכום ביטוח התכולה', required: true, min: 1_000 };
  const deposits: TypeField = { key: 'total_deposits', kind: 'number', labelHe: 'סך ההפקדות המצטבר', required: false, min: 0 };

  const reasonOf = (values: Record<string, unknown>, fields: TypeField[], anyOf: string[] = []) => typeFieldsCheck({ ...answer, ...values }, ctx, fields, anyOf).reason;

  it('a required field that was not found: the generic text, and the text of the field', () => {
    assert.equal(reasonOf({ account_number: null }, [text]), 'השדה "מספר חשבון" לא נמצא במסמך');
    assert.equal(reasonOf({ title: '' }, [hinted]), 'חסרה הכותרת');
  });

  it('a date, a year and a number that are not well formed', () => {
    assert.equal(reasonOf({ period_from: '31/12/2025' }, [date]), 'השדה "תחילת תקופת הביטוח" אינו תאריך בפורמט YYYY-MM-DD (31/12/2025)');
    assert.equal(reasonOf({ production_year: 1900 }, [year]), 'השדה "שנת ייצור" אינו שנה סבירה (1900)');
    assert.equal(reasonOf({ production_year: 2027 }, [year]), 'השדה "שנת ייצור" אינו שנה סבירה (2027)');
    assert.equal(reasonOf({ production_year: 2026 }, [year]), null);
    assert.equal(reasonOf({ closing_balance: 'הרבה' }, [amount]), 'השדה "יתרה ליום 31.12" אינו מספר');
  });

  it('a number below the bound of its field', () => {
    assert.equal(reasonOf({ closing_balance: -1_250.5 }, [amount]), 'השדה "יתרה ליום 31.12" שלילי (-1,250.5)');
    assert.equal(reasonOf({ contents_sum: 999 }, [sum]), 'השדה "סכום ביטוח התכולה" קטן מ-1,000 (999)');
  });

  it('a text that does not fit its pattern: the generic text, and the text of the field', () => {
    assert.equal(reasonOf({ license_plate: '12-345' }, [plate]), 'השדה "מספר רישוי" אינו בפורמט הנדרש (12-345)');
    assert.equal(reasonOf({ title: 'דוח' }, [hinted]), 'הכותרת שגויה');
  });

  it('none of the "any of" group was found', () => {
    assert.equal(
      reasonOf({ closing_balance: null, total_deposits: null }, [amount, deposits], ['closing_balance', 'total_deposits']),
      'אף אחד מהשדות "יתרה ליום 31.12" / "סך ההפקדות המצטבר" לא נמצא במסמך',
    );
    assert.equal(reasonOf({ closing_balance: null, total_deposits: 0 }, [amount, deposits], ['closing_balance', 'total_deposits']), null);
  });

  it('two faults: the first field in the list answers, and a field fault answers before the group', () => {
    assert.equal(reasonOf({ account_number: null, period_from: 'x' }, [text, date]), 'השדה "מספר חשבון" לא נמצא במסמך');
    assert.equal(reasonOf({ account_number: null, period_from: 'x' }, [date, text]), 'השדה "תחילת תקופת הביטוח" אינו תאריך בפורמט YYYY-MM-DD (x)');
    assert.equal(
      reasonOf({ account_number: null, closing_balance: null, total_deposits: null }, [amount, deposits, text], ['closing_balance', 'total_deposits']),
      'השדה "מספר חשבון" לא נמצא במסמך',
    );
  });
});

const identity: IdentityContext = {
  clientName: 'ניב תמיר',
  clientId: CLIENT_ID,
  clientIdSource: 'monday_crm',
  spouse: EMPTY_SPOUSE,
  maritalStatus: null,
  subjectMatch: true,
};
const party = (name: string | null, id: string | null): PartyInput => ({ name, printedId: id ?? '', printedIdValid: id !== null && id !== BAD_ID, role: 'owner' });
const spouseNamed: SpouseOnFile = { name: 'מיכל תמיר', idNumber: null, nameSource: 'questionnaire', idSource: null };
const spouseFull: SpouseOnFile = { name: 'מיכל תמיר', idNumber: SPOUSE_ID, nameSource: 'questionnaire', idSource: 'questionnaire' };
const reasons = (parties: PartyInput[], over: Partial<IdentityContext> = {}): Record<string, string | null> =>
  Object.fromEntries(resolveDocumentOwners(parties, { ...identity, ...over }).checks.map((c) => [c.key, c.reason]));

describe('pinned failure texts of verify_extraction: whose document it is', () => {
  it('one owner whose printed id is not of the household: the four reasons, in their order', () => {
    const invalid = 'מספר תעודת הזהות במסמך אינו של הלקוח ואינו של בן/בת הזוג הרשומים';
    const third = 'מספר תעודת הזהות במסמך אינו של הלקוח ואינו של בן/בת הזוג הרשומים — המסמך שייך לאדם אחר';
    const notMarried = 'מספר תעודת הזהות במסמך אינו של הלקוח, והלקוח רשום כלא נשוי';
    assert.equal(resolveParty(party('מיכל תמיר', BAD_ID), identity).reason, invalid);
    assert.equal(resolveParty(party('דנה לוי', THIRD_ID), { ...identity, spouse: spouseFull }).reason, third);
    assert.equal(resolveParty(party('מיכל תמיר', SPOUSE_ID), { ...identity, maritalStatus: 'not_married' }).reason, notMarried);
    assert.equal(
      resolveParty(party('דנה לוי', SPOUSE_ID), { ...identity, spouse: spouseNamed }).reason,
      'המסמך רשום על שם "דנה לוי" ואינו תואם את שם בן/בת הזוג הרשומים ("מיכל תמיר")',
    );
    assert.equal(
      resolveParty(party(null, SPOUSE_ID), { ...identity, spouse: spouseNamed }).reason,
      'המסמך רשום על שם "לא מצוין" ואינו תואם את שם בן/בת הזוג הרשומים ("מיכל תמיר")',
    );
    // Which one answers when several hold: an id that is not a real id, then a
    // spouse id on file, then "not married", then the name.
    assert.equal(resolveParty(party('דנה לוי', BAD_ID), { ...identity, spouse: spouseFull, maritalStatus: 'not_married' }).reason, invalid);
    assert.equal(resolveParty(party('דנה לוי', THIRD_ID), { ...identity, spouse: spouseFull, maritalStatus: 'not_married' }).reason, third);
    assert.equal(resolveParty(party('דנה לוי', SPOUSE_ID), { ...identity, spouse: spouseNamed, maritalStatus: 'not_married' }).reason, notMarried);
    // An id that may be the spouse's has no reason.
    assert.equal(resolveParty(party('מיכל תמיר', SPOUSE_ID), identity).reason, null);
  });

  it('id_matches_client: the reason of the owner, the several-owners text, and the plain text', () => {
    assert.equal(
      reasons([party('דנה לוי', THIRD_ID)], { spouse: spouseFull }).id_matches_client,
      'מספר תעודת הזהות במסמך אינו של הלקוח ואינו של בן/בת הזוג הרשומים — המסמך שייך לאדם אחר',
    );
    assert.equal(
      reasons([party('תמיר מיכל', SPOUSE_ID), party('תמיר דנה', THIRD_ID)]).id_matches_client,
      'המסמך רשום על שם כמה בעלים, ואין שם בן/בת זוג רשום שלפיו ניתן לזהות מי מהם בן/בת הזוג',
    );
    // An owner whose id may be the spouse's is adopted: no reason.
    assert.equal(reasons([party('מיכל תמיר', SPOUSE_ID)], { spouse: spouseNamed }).id_matches_client, null);
    // The third text of this check ("...אינו תואם את זה הרשום ללקוח") cannot be
    // reached through resolveDocumentOwners: with a client id on file, an owner
    // with a printed id either has a reason of its own, or may be the spouse,
    // and then it is adopted (one owner) or the several-owners text answers.
  });

  it('client_id_on_file: the client has no id on file', () => {
    assert.equal(
      reasons([party('ניב תמיר', THIRD_ID)], { clientId: '', clientIdSource: null }).client_id_on_file,
      'ללקוח אין מספר תעודת זהות רשום — לא בפרטי הכניסה לרשות המסים ולא בכרטיס ה-CRM ב-monday — ולכן לא ניתן היה להשוות את המספרים שבמסמך',
    );
  });

  it('subject: no owner, an owner of another household by id, and an owner with another name', () => {
    assert.equal(reasons([]).subject, 'שם בעל המסמך אינו מופיע במסמך ולא ניתן לוודא שהוא שייך ללקוח');
    assert.equal(
      reasons([party('דנה לוי', THIRD_ID), party(null, null)], { spouse: spouseFull }).subject,
      'המסמך רשום על שם "דנה לוי, לא מצוין" עם תעודת זהות שאינה של הלקוח ואינה של בן/בת הזוג',
    );
    assert.equal(reasons([party('דנה לוי', null)]).subject, 'המסמך רשום על שם "דנה לוי" ואינו תואם את שם הלקוח');
    assert.equal(reasons([party('דנה לוי', null)], { spouse: spouseNamed }).subject, 'המסמך רשום על שם "דנה לוי" ואינו תואם את שם הלקוח או את שם בן/בת הזוג');
    assert.equal(reasons([party('ניב תמיר', null)]).subject, null);
  });

  it('spouse_adopted and co_owners never fail: they report a value', () => {
    const adopted = resolveDocumentOwners([party('מיכל תמיר', SPOUSE_ID)], identity);
    assert.deepEqual(
      adopted.checks.find((c) => c.key === 'spouse_adopted'),
      { key: 'spouse_adopted', passed: true, reason: null, observed: '••••••782', expected: 'מיכל תמיר' },
    );
    const nameless = resolveDocumentOwners([party(null, SPOUSE_ID)], identity);
    assert.equal(nameless.checks.find((c) => c.key === 'spouse_adopted')!.expected, 'name unknown');
    const joint = resolveDocumentOwners([party('תמיר ניב', null), party('תמיר מיכל', SPOUSE_ID), party(null, null)], identity);
    assert.deepEqual(
      joint.checks.find((c) => c.key === 'co_owners'),
      { key: 'co_owners', passed: true, reason: null, observed: 'תמיר מיכל (••••••782) · לא מצוין', expected: null },
    );
  });
});

describe('pinned failure texts of verify_extraction: through the verdict of a type', () => {
  it('the reasons of a failed document are the texts of its failed checks, in the order of the list', () => {
    const verdict = loanTaken.verify(
      { ...answer, legible: false, is_expected_type: false, actual_kind: 'נסח טאבו', as_of_date: '2024-12-31', outstanding_balance: -1 },
      { ...ctx, documentName: 'אישור יתרת הלוואה' },
    );
    assert.deepEqual(verdict.reasons, [
      'הקובץ אינו קריא דיו כדי לאמת את תוכנו',
      'הקובץ אינו המסמך הנדרש (זוהה: נסח טאבו)',
      'המסמך מתייחס לתאריך 2024-12-31 במקום ליום 31.12.2025 (המועד הקובע)',
      'השדה "יתרת ההלוואה ליום 31.12" שלילי (-1)',
    ]);
  });
});
