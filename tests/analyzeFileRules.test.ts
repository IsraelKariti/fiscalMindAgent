import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CAPITAL_DOCUMENT_TYPE_VALUES,
  CapitalFileAnalysisSchema,
  MAX_HOLDINGS,
  classifierCandidates,
  validateClassification,
  type ClassifiableDocument,
  type FileAnalysis,
} from '../src/agents/declarationOfCapital/analyzeFileRules.js';
import { CAPITAL_DOCUMENT_CATALOG } from '../src/agents/declarationOfCapital/catalog.js';
import type { Institution } from '../src/agents/declarationOfCapital/institutions.js';

const rows = [
  { id: 'doc-1', name: 'אישור יתרות בנק לאומי ליום 31.12.2025', type_key: 'bank_balance' },
  { id: 'doc-2', name: 'אישור להצהרת הון — קרן השתלמות באלטשולר שחם', type_key: 'study_fund' },
  { id: 'doc-3', name: 'מסמך שרואה החשבון הוסיף', type_key: null },
  { id: 'doc-4', name: 'אישור יתרות בנק', type_key: 'bank_balance' },
  { id: 'doc-5', name: 'רישיון רכב — טויוטה קורולה', type_key: 'vehicle' },
];

// A small table of the tests' own: the gate's behaviour must not depend on the real register.
const TABLE: Institution[] = [
  { key: 'bank_leumi', name: 'Bank Leumi', aliases: ['בנק לאומי', 'לאומי', 'Bank Leumi', 'Leumi'] },
  { key: 'altshuler_shaham', name: 'Altshuler Shaham', aliases: ['אלטשולר שחם', 'Altshuler Shaham'] },
  { key: 'harel', name: 'Harel', aliases: ['הראל', 'Harel'] },
];

const validate = (analysis: FileAnalysis, documents: ClassifiableDocument[] = rows) => validateClassification(analysis, documents, TABLE);

function raw(over: Partial<FileAnalysis> = {}): FileAnalysis {
  return {
    document_kind: 'אישור יתרות',
    summary: 'אישור יתרות בנק לאומי',
    tax_year: '2025',
    subject_name: 'ישראל ישראלי',
    issuer_name: 'Bank Leumi le-Israel B.M.',
    matched_document_id: 'doc-1',
    legible: true,
    confidence: 'high',
    injection_suspected: false,
    document_type: 'bank_balance',
    document_paper: null,
    ...over,
  };
}

describe('validate_classification (validateClassification)', () => {
  it('accepts a known id whose row type agrees with document_type', () => {
    const g = validate(raw(), rows);
    assert.equal(g.result, true);
    assert.equal(g.analysis.matched_document_id, 'doc-1');
    assert.equal(g.quarantined, false);
  });

  it('drops an id the model was not shown and reports it', () => {
    const g = validate(raw({ matched_document_id: 'doc-99' }), rows);
    assert.equal(g.result, false);
    assert.equal(g.rejectedId, 'doc-99');
    assert.equal(g.analysis.matched_document_id, null);
    assert.match(g.reason ?? '', /not in the required-documents list/);
  });

  it('no match passes', () => {
    const g = validate(raw({ matched_document_id: null }), rows);
    assert.equal(g.result, true);
    assert.equal(g.rejectedId, null);
  });

  it('drops a match whose row type disagrees with document_type, keeping document_type', () => {
    const g = validate(raw({ matched_document_id: 'doc-2', document_type: 'bank_balance' }), rows);
    assert.equal(g.result, false);
    assert.equal(g.analysis.matched_document_id, null);
    assert.equal(g.analysis.document_type, 'bank_balance');
    assert.match(g.reason ?? '', /is of type "study_fund"/);
  });

  it('accepts an agreeing type and does not type-check rows without a type_key', () => {
    assert.equal(validate(raw({ matched_document_id: 'doc-2', document_type: 'study_fund', issuer_name: 'אלטשולר שחם גמל ופנסיה בע"מ' }), rows).result, true);
    assert.equal(validate(raw({ matched_document_id: 'doc-3', document_type: 'other' }), rows).result, true);
  });

  it('skips the type check when the answer carries no document_type (doc collector)', () => {
    const { document_type: _omit, ...noType } = raw({ matched_document_id: 'doc-2', issuer_name: 'Altshuler Shaham Gemel & Pension' });
    assert.equal(validate(noType, rows).result, true);
  });

  it('quarantines suspected injection and illegible files with the verdict untouched', () => {
    const inj = validate(raw({ injection_suspected: true }), rows);
    assert.equal(inj.quarantined, true);
    assert.equal(inj.quarantineReason, 'injection suspected');
    assert.equal(inj.analysis.injection_suspected, true);
    assert.equal(inj.result, true);
    const ill = validate(raw({ legible: false }), rows);
    assert.equal(ill.quarantined, true);
    assert.equal(ill.quarantineReason, 'illegible');
  });

  it('reports the checks that ran: drop rules decide result, quarantine is reported alongside', () => {
    assert.deepEqual(validate(raw(), rows).checks, [
      { key: 'matched_id_known', passed: true, note: null, observed: 'doc-1', expected: null },
      { key: 'matched_type_agrees', passed: true, note: null, observed: 'bank_balance', expected: 'bank_balance' },
      { key: 'issuer_matches_item', passed: true, note: null, observed: 'Bank Leumi', expected: 'Bank Leumi' },
      { key: 'not_injection_suspected', passed: true, note: null, observed: 'injection_suspected: false', expected: null },
      { key: 'legible', passed: true, note: null, observed: 'legible: true', expected: null },
    ]);

    const unknown = validate(raw({ matched_document_id: 'doc-99' }), rows);
    assert.equal(unknown.result, false);
    assert.deepEqual(
      unknown.checks.map((c) => [c.key, c.passed]),
      [['matched_id_known', false], ['not_injection_suspected', true], ['legible', true]],
    );
    assert.match(unknown.checks[0]!.note ?? '', /doc-99/);

    const mismatch = validate(raw({ matched_document_id: 'doc-2', document_type: 'bank_balance' }), rows);
    assert.deepEqual(
      mismatch.checks.map((c) => [c.key, c.passed]),
      [['matched_id_known', true], ['matched_type_agrees', false], ['not_injection_suspected', true], ['legible', true]],
    );
    assert.match(mismatch.checks[1]!.note ?? '', /study_fund/);
    assert.equal(mismatch.checks[1]!.observed, 'bank_balance');
    assert.equal(mismatch.checks[1]!.expected, 'study_fund');

    // No match proposed: the id checks did not run.
    assert.deepEqual(
      validate(raw({ matched_document_id: null }), rows).checks.map((c) => c.key),
      ['not_injection_suspected', 'legible'],
    );

    const inj = validate(raw({ injection_suspected: true }), rows);
    assert.equal(inj.result, true);
    assert.deepEqual(inj.checks.find((c) => c.key === 'not_injection_suspected'), {
      key: 'not_injection_suspected',
      passed: false,
      note: 'injection suspected',
      observed: 'injection_suspected: true',
      expected: null,
    });
    assert.equal(validate(raw({ legible: false }), rows).checks.find((c) => c.key === 'legible')?.passed, false);
  });

  it('company check: drops a match between two different companies and tells why', () => {
    const g = validate(raw({ matched_document_id: 'doc-2', document_type: 'study_fund', issuer_name: 'Harel Pension & Gemel' }));
    assert.equal(g.result, false);
    assert.equal(g.rejectedId, 'doc-2');
    assert.equal(g.analysis.matched_document_id, null);
    assert.match(g.analysis.match_dropped ?? '', /companies differ/);
    assert.deepEqual(g.checks.find((c) => c.key === 'issuer_matches_item'), {
      key: 'issuer_matches_item',
      passed: false,
      note: 'companies differ: the file is from Harel, the item names Altshuler Shaham',
      observed: 'Harel',
      expected: 'Altshuler Shaham',
    });
  });

  it('company check: Hebrew and English forms of one company agree', () => {
    const g = validate(raw({ issuer_name: 'בנק לאומי לישראל בע"מ' }));
    assert.equal(g.result, true);
    assert.equal(g.analysis.matched_document_id, 'doc-1');
    assert.equal(g.analysis.match_dropped, undefined);
  });

  it('company check (strict): an unidentified file company drops the match', () => {
    for (const issuer of ['קופת גמל קטנה בע"מ', null]) {
      const g = validate(raw({ issuer_name: issuer }));
      assert.equal(g.result, false);
      assert.equal(g.analysis.matched_document_id, null);
      assert.equal(g.analysis.match_dropped, 'file company not identified');
    }
  });

  it('company check: an item that names no company keeps the match on the type agreement', () => {
    const g = validate(raw({ matched_document_id: 'doc-4' }));
    assert.equal(g.result, true);
    assert.equal(g.analysis.matched_document_id, 'doc-4');
    assert.equal(g.analysis.match_dropped, undefined);
    assert.deepEqual(g.checks.find((c) => c.key === 'issuer_matches_item'), {
      key: 'issuer_matches_item',
      passed: true,
      note: null,
      observed: 'Bank Leumi',
      expected: 'not identified',
    });
    // The type check still runs first: a file of another type is dropped before the company check.
    const typed = validate(raw({ matched_document_id: 'doc-4', document_type: 'study_fund' }));
    assert.equal(typed.result, false);
    assert.equal(typed.checks.some((c) => c.key === 'issuer_matches_item'), false);
  });

  it('company check does not run for types that are not institution-bound, nor without a match', () => {
    const vehicle = validate(raw({ matched_document_id: 'doc-5', document_type: 'vehicle', issuer_name: null }));
    assert.equal(vehicle.result, true);
    assert.equal(vehicle.checks.some((c) => c.key === 'issuer_matches_item'), false);
    assert.equal(validate(raw({ matched_document_id: null })).checks.some((c) => c.key === 'issuer_matches_item'), false);
    // A match already dropped by the type check is not compared again.
    const typed = validate(raw({ matched_document_id: 'doc-2', document_type: 'bank_balance' }));
    assert.equal(typed.checks.some((c) => c.key === 'issuer_matches_item'), false);
  });

  it('classifierCandidates offers only items agreed with the client', () => {
    const statuses = ['unresolved', 'not_required', 'retired', 'pending', 'claimed', 'collected', 'approved'];
    assert.deepEqual(
      classifierCandidates(statuses.map((status) => ({ status }))).map((r) => r.status),
      ['pending', 'claimed', 'collected', 'approved'],
    );
  });

  describe('accounts list (holdings)', () => {
    const two = [
      { product: 'ביטוח מנהלים', holder_name: 'תמיר ניב', account_number: '12345678' },
      { product: 'ביטוח מנהלים', holder_name: null, account_number: null },
    ];

    it('is kept for an institution-bound type, without touching the verdict or the checks', () => {
      const without = validate(raw());
      const g = validate(raw({ holdings: two, holdings_partial: false }));
      assert.deepEqual(g.analysis.holdings, two);
      assert.equal(g.analysis.holdings_partial, false);
      assert.equal(g.result, without.result);
      assert.deepEqual(g.checks, without.checks);
    });

    it('is dropped for a type that is not institution-bound, same checks as before', () => {
      const vehicle = raw({ matched_document_id: 'doc-5', document_type: 'vehicle', issuer_name: null });
      const g = validate({ ...vehicle, holdings: two, holdings_partial: true });
      assert.deepEqual(g.analysis.holdings, []);
      assert.equal(g.analysis.holdings_partial, false);
      assert.equal(g.result, true);
      assert.deepEqual(g.checks, validate(vehicle).checks);
    });

    it('is cut to the maximum and flagged partial', () => {
      const many = Array.from({ length: MAX_HOLDINGS + 3 }, (_, i) => ({ product: 'קרן השתלמות', holder_name: null, account_number: String(i) }));
      const g = validate(raw({ holdings: many, holdings_partial: false }));
      assert.equal(g.analysis.holdings?.length, MAX_HOLDINGS);
      assert.equal(g.analysis.holdings_partial, true);
    });

    it('an analysis stored before the list existed passes through without it', () => {
      const g = validate(raw());
      assert.equal(g.analysis.holdings, undefined);
      assert.equal(g.analysis.holdings_partial, undefined);
    });

    it('the answer schema requires the list; a null holder and number are valid', () => {
      assert.throws(() => CapitalFileAnalysisSchema.parse(raw()));
      const parsed = CapitalFileAnalysisSchema.parse(raw({ holdings: two, holdings_partial: false, employer_name: null }));
      assert.equal(parsed.holdings[1]!.holder_name, null);
    });
  });

  describe('employer (employer_name)', () => {
    const fund = (over: Partial<FileAnalysis> = {}) =>
      raw({ document_type: 'study_fund', matched_document_id: null, issuer_name: 'מיטב גמל ופנסיה בע"מ', ...over });

    it('is kept for an employer-bound type, without touching the verdict or the checks', () => {
      const without = validate(fund());
      const g = validate(fund({ employer_name: 'פרייסמנס בע"מ' }));
      assert.equal(g.analysis.employer_name, 'פרייסמנס בע"מ');
      assert.equal(g.result, without.result);
      assert.deepEqual(g.checks, without.checks);
    });

    it('is nulled for a type that is not employer-bound, same checks as before', () => {
      const bank = raw();
      const g = validate({ ...bank, employer_name: 'פרייסמנס בע"מ' });
      assert.equal(g.analysis.employer_name, null);
      assert.deepEqual(g.checks, validate(bank).checks);
      const insurance = raw({ document_type: 'life_insurance_savings', matched_document_id: null, employer_name: 'פרייסמנס בע"מ' });
      assert.equal(validate(insurance).analysis.employer_name, null);
    });

    it('an analysis stored before the field existed passes through without it', () => {
      assert.equal(validate(fund()).analysis.employer_name, undefined);
    });

    it('the answer schema requires the field; null is valid', () => {
      const two = [{ product: 'קרן השתלמות', holder_name: null, account_number: null }];
      assert.throws(() => CapitalFileAnalysisSchema.parse(fund({ holdings: two, holdings_partial: false })));
      const parsed = CapitalFileAnalysisSchema.parse(fund({ holdings: two, holdings_partial: false, employer_name: null }));
      assert.equal(parsed.employer_name, null);
    });
  });

  it('never mutates the input', () => {
    const input = raw({ matched_document_id: 'doc-99' });
    validate(input, rows);
    assert.equal(input.matched_document_id, 'doc-99');
  });

  describe('papers (openspec document-papers)', () => {
    const contract = { id: 'doc-re-1', name: 'חוזה רכישה — דינוביץ 47', type_key: 'real_estate', paper_key: 'purchase_contract' };
    const appendix = { id: 'doc-re-2', name: 'נספח תשלומים — דינוביץ 47', type_key: 'real_estate', paper_key: 'payments_appendix' };
    const oldRow = { id: 'doc-re-old', name: 'חוזה רכישה — הרצל 5', type_key: 'real_estate' };
    const property = [...rows, contract, appendix, oldRow];
    const re = (over: Partial<FileAnalysis> = {}) =>
      raw({ document_type: 'real_estate', issuer_name: null, matched_document_id: 'doc-re-1', document_paper: 'purchase_contract', ...over });

    it('keeps a match whose papers agree and reports matched_paper_agrees after the type check', () => {
      const g = validate(re(), property);
      assert.equal(g.result, true);
      assert.equal(g.analysis.matched_document_id, 'doc-re-1');
      assert.deepEqual(
        g.checks.map((c) => c.key),
        ['matched_id_known', 'matched_type_agrees', 'matched_paper_agrees', 'not_injection_suspected', 'legible'],
      );
      assert.deepEqual(g.checks[2], { key: 'matched_paper_agrees', passed: true, note: null, observed: 'purchase_contract', expected: 'purchase_contract' });
    });

    it('drops a registry extract offered to the contract item, with the two papers in the check', () => {
      const g = validate(re({ document_paper: 'tabu_extract' }), property);
      assert.equal(g.result, false);
      assert.equal(g.analysis.matched_document_id, null);
      assert.equal(g.analysis.document_paper, 'tabu_extract');
      assert.match(g.analysis.match_dropped ?? '', /papers differ/);
      assert.deepEqual(g.checks[2], {
        key: 'matched_paper_agrees',
        passed: false,
        note: 'papers differ: the file is "tabu_extract", the item is "purchase_contract"',
        observed: 'tabu_extract',
        expected: 'purchase_contract',
      });
      // The company check never runs for a property; quarantine checks still follow.
      assert.deepEqual(g.checks.map((c) => c.key), ['matched_id_known', 'matched_type_agrees', 'matched_paper_agrees', 'not_injection_suspected', 'legible']);
    });

    it('drops a match when the file carries no paper', () => {
      const g = validate(re({ document_paper: null }), property);
      assert.equal(g.result, false);
      assert.equal(g.analysis.matched_document_id, null);
      assert.equal(g.checks[2]!.note, 'file paper not identified');
      assert.equal(g.checks[2]!.observed, 'not identified');
    });

    it('is absent for a row without a paper and when an earlier check dropped the match', () => {
      const old = validate(re({ matched_document_id: 'doc-re-old', document_paper: 'tabu_extract' }), property);
      assert.equal(old.result, true);
      assert.equal(old.analysis.matched_document_id, 'doc-re-old');
      assert.ok(!old.checks.some((c) => c.key === 'matched_paper_agrees'));
      const bank = validate(raw(), rows);
      assert.ok(!bank.checks.some((c) => c.key === 'matched_paper_agrees'));
      const typeMismatch = validate(re({ document_type: 'vehicle', document_paper: null }), property);
      assert.deepEqual(typeMismatch.checks.map((c) => c.key), ['matched_id_known', 'matched_type_agrees', 'not_injection_suspected', 'legible']);
    });

    it('a paper that is not of the answered type counts as no paper', () => {
      const g = validate(raw({ document_type: 'vehicle', document_paper: 'purchase_contract', matched_document_id: 'doc-5' }), rows);
      assert.equal(g.analysis.document_paper, null);
      assert.equal(g.result, true);
      const stale = validate(re({ document_paper: 'fund_name' as string }), property);
      assert.equal(stale.analysis.document_paper, null);
      assert.equal(stale.analysis.matched_document_id, null);
    });

    it('the answer schema requires the paper from the closed list; null is valid', () => {
      assert.equal(CapitalFileAnalysisSchema.parse(re({ holdings: [], holdings_partial: false, employer_name: null })).document_paper, 'purchase_contract');
      assert.equal(CapitalFileAnalysisSchema.parse(re({ document_paper: null, holdings: [], holdings_partial: false, employer_name: null })).document_paper, null);
      assert.throws(() => CapitalFileAnalysisSchema.parse(re({ document_paper: 'invoice', holdings: [], holdings_partial: false, employer_name: null })));
      const { document_paper: _dropped, ...without } = re({ holdings: [], holdings_partial: false, employer_name: null });
      assert.throws(() => CapitalFileAnalysisSchema.parse(without));
    });
  });

  it('document_type is the closed catalog + other list', () => {
    assert.deepEqual(CAPITAL_DOCUMENT_TYPE_VALUES, [...CAPITAL_DOCUMENT_CATALOG.map((t) => t.key), 'other']);
    assert.throws(() => CapitalFileAnalysisSchema.parse(raw({ document_type: 'invoice' })));
    assert.equal(
      CapitalFileAnalysisSchema.parse(raw({ document_type: 'other', holdings: [], holdings_partial: false, employer_name: null })).document_type,
      'other',
    );
  });
});

// Every failure text of the gate, pinned in full (openspec `code-gates`, "Every code check is its own file"):
// the checks moved to their own files, and no text may change on the way.
describe('pinned failure texts of validate_classification', () => {
  const noteOf = (g: ReturnType<typeof validate>, key: string) => g.checks.find((c) => c.key === key)?.note;

  it('matched_id_known', () => {
    const g = validate(raw({ matched_document_id: 'doc-99' }), rows);
    assert.equal(noteOf(g, 'matched_id_known'), 'matched id "doc-99" is not in the required-documents list');
    assert.equal(g.reason, 'matched id "doc-99" is not in the required-documents list');
  });

  it('matched_type_agrees', () => {
    const g = validate(raw({ matched_document_id: 'doc-2', document_type: 'bank_balance' }), rows);
    assert.equal(noteOf(g, 'matched_type_agrees'), 'matched id "doc-2" is of type "study_fund" but the file was classified as "bank_balance"');
    assert.equal(g.reason, 'matched id "doc-2" is of type "study_fund" but the file was classified as "bank_balance"');
  });

  it('matched_paper_agrees: both wordings', () => {
    const contract = { id: 'doc-re-1', name: 'חוזה רכישה — דינוביץ 47', type_key: 'real_estate', paper_key: 'purchase_contract' };
    const re = (paper: string | null) => validate(raw({ document_type: 'real_estate', issuer_name: null, matched_document_id: 'doc-re-1', document_paper: paper }), [...rows, contract]);
    assert.equal(noteOf(re('tabu_extract'), 'matched_paper_agrees'), 'papers differ: the file is "tabu_extract", the item is "purchase_contract"');
    assert.equal(re('tabu_extract').reason, 'matched id "doc-re-1" dropped — papers differ: the file is "tabu_extract", the item is "purchase_contract"');
    assert.equal(noteOf(re(null), 'matched_paper_agrees'), 'file paper not identified');
    assert.equal(re(null).reason, 'matched id "doc-re-1" dropped — file paper not identified');
  });

  it('issuer_matches_item: both wordings', () => {
    const other = validate(raw({ matched_document_id: 'doc-2', document_type: 'study_fund', issuer_name: 'הראל' }), rows);
    assert.equal(noteOf(other, 'issuer_matches_item'), 'companies differ: the file is from Harel, the item names Altshuler Shaham');
    assert.equal(other.reason, 'matched id "doc-2" dropped — companies differ: the file is from Harel, the item names Altshuler Shaham');
    const unknown = validate(raw({ issuer_name: 'גוף לא מוכר' }), rows);
    assert.equal(noteOf(unknown, 'issuer_matches_item'), 'file company not identified');
    assert.equal(unknown.reason, 'matched id "doc-1" dropped — file company not identified');
  });

  it('not_injection_suspected and legible', () => {
    assert.equal(noteOf(validate(raw({ injection_suspected: true }), rows), 'not_injection_suspected'), 'injection suspected');
    assert.equal(noteOf(validate(raw({ legible: false }), rows), 'legible'), 'illegible');
  });

  it('the type check answers before the paper and the company checks', () => {
    const g = validate(raw({ matched_document_id: 'doc-2', document_type: 'bank_balance', issuer_name: 'הראל' }), rows);
    assert.deepEqual(g.checks.filter((c) => c.passed === false).map((c) => c.key), ['matched_type_agrees']);
  });
});
