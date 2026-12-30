import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assignFilesToNewRows, companyRefusal, decideCollectOrClaim, filterPairsByCompany, paperRefusal, tieTypesAgree } from '../src/agents/declarationOfCapital/fileTies.js';
import { applicableFilePairs } from '../src/agents/shared/fileEvidence.js';
import type { Institution } from '../src/agents/declarationOfCapital/institutions.js';
import type { ClientFileRow, FileAnalysis } from '../src/db/types.js';

const TABLE: Institution[] = [
  { key: 'altshuler_shaham', name: 'Altshuler Shaham', aliases: ['אלטשולר שחם', 'Altshuler Shaham'] },
  { key: 'harel', name: 'Harel', aliases: ['הראל', 'Harel'] },
];

function file(id: string, over: Partial<ClientFileRow> = {}, analysis: Partial<FileAnalysis> = {}): ClientFileRow {
  return {
    id,
    client_id: 'c1',
    client_document_id: null,
    analysis_status: 'done',
    parent_file_id: null,
    analysis: {
      document_kind: 'אישור מס להצהרת הון',
      summary: '',
      tax_year: '2025',
      subject_name: 'ישראל ישראלי',
      issuer_name: 'Harel Pension & Gemel',
      matched_document_id: null,
      legible: true,
      confidence: 'high',
      injection_suspected: false,
      document_type: 'study_fund',
      ...analysis,
    },
    ...over,
  } as ClientFileRow;
}

const altshuler = { id: 'd-alt', name: 'אישור להצהרת הון — קרן השתלמות באלטשולר שחם', type_key: 'study_fund' };
const harel = { id: 'd-harel', name: 'אישור להצהרת הון — קרן השתלמות בהראל', type_key: 'study_fund' };
const smallFund = { id: 'd-small', name: 'קרן השתלמות של ההנדסאים', type_key: 'study_fund' };
const vehicle = { id: 'd-car', name: 'רישיון רכב — טויוטה', type_key: 'vehicle' };

describe('companyRefusal', () => {
  it('lets a tie through when the type is not institution-bound', () => {
    assert.equal(companyRefusal(file('f', {}, { issuer_name: null }), vehicle, false, TABLE), null);
  });

  it('lets the same company through, in either language', () => {
    assert.equal(companyRefusal(file('f'), harel, false, TABLE), null);
    assert.equal(companyRefusal(file('f', {}, { issuer_name: 'הראל פנסיה וגמל בע"מ' }), harel, false, TABLE), null);
  });

  it('refuses two identified, different companies — also with the client\'s words', () => {
    assert.equal(companyRefusal(file('f'), altshuler, false, TABLE), 'companies_differ');
    assert.equal(companyRefusal(file('f'), altshuler, true, TABLE), 'companies_differ');
  });

  it('an unidentified file company needs the client\'s quoted words', () => {
    const unknownIssuer = file('f', {}, { issuer_name: 'קרן ההנדסאים' });
    assert.equal(companyRefusal(unknownIssuer, smallFund, false, TABLE), 'company_unidentified_no_client_quote');
    assert.equal(companyRefusal(unknownIssuer, smallFund, true, TABLE), null);
    // A file analysed before issuer_name existed.
    const { issuer_name: _omit, ...old } = file('f').analysis!;
    assert.equal(companyRefusal(file('f', { analysis: old as FileAnalysis }), harel, false, TABLE), 'company_unidentified_no_client_quote');
  });

  it('an item that names no company is tied on the type agreement, without the client\'s words', () => {
    assert.equal(companyRefusal(file('f'), smallFund, false, TABLE), null);
    assert.equal(companyRefusal(file('f'), smallFund, true, TABLE), null);
    // The file's analysed type must be the item's type.
    assert.equal(companyRefusal(file('f', {}, { document_type: 'pension_provident' }), smallFund, false, TABLE), 'type_differs');
    assert.equal(companyRefusal(file('f', {}, { document_type: 'pension_provident' }), smallFund, true, TABLE), 'type_differs');
  });
});

// openspec `document-extraction`, "A mortgage balance may be read from a bank
// account report": the report of a bank account may be tied to a mortgage item.
describe('a bank account report and a mortgage item', () => {
  const BANKS: Institution[] = [
    { key: 'discount', name: 'Discount', aliases: ['דיסקונט', 'Discount'] },
    { key: 'mizrahi_tefahot', name: 'Mizrahi Tefahot', aliases: ['מזרחי טפחות', 'Mizrahi Tefahot'] },
  ];
  const bankReport = (over: Partial<ClientFileRow> = {}) =>
    file('f-bank', over, { document_kind: 'דוח שנתי מפורט לחשבון', issuer_name: 'בנק דיסקונט לישראל בע"מ', document_type: 'bank_balance' });
  const bankItem = { id: 'd-bank', name: 'אישור יתרות בנק דיסקונט ליום 31.12.2025', type_key: 'bank_balance' };
  const mortgageNoBank = { id: 'd-mort', name: 'אישור יתרת משכנתא ליום 31.12.2025', type_key: 'mortgage_balance' };
  const mortgageDiscount = { id: 'd-mort-disc', name: 'אישור יתרת משכנתא בנק דיסקונט ליום 31.12.2025', type_key: 'mortgage_balance' };
  const mortgageMizrahi = { id: 'd-mort-miz', name: 'אישור יתרת משכנתא מזרחי טפחות ליום 31.12.2025', type_key: 'mortgage_balance' };
  const securitiesNoCompany = { id: 'd-sec', name: 'אישור יתרת תיק ניירות ערך ליום 31.12.2025', type_key: 'securities_portfolio' };

  it('the types of a tie agree when they are equal, or for a bank file with a mortgage item', () => {
    assert.equal(tieTypesAgree('study_fund', 'study_fund'), true);
    assert.equal(tieTypesAgree('bank_balance', 'mortgage_balance'), true);
    // One direction only: a mortgage letter is not a report of the bank account.
    assert.equal(tieTypesAgree('mortgage_balance', 'bank_balance'), false);
    assert.equal(tieTypesAgree('bank_balance', 'securities_portfolio'), false);
    assert.equal(tieTypesAgree('bank_balance', 'loan_taken'), false);
    assert.equal(tieTypesAgree(undefined, 'mortgage_balance'), false);
    assert.equal(tieTypesAgree(null, 'mortgage_balance'), false);
    assert.equal(tieTypesAgree('bank_balance', null), false);
  });

  it('a mortgage item that names no bank takes the bank file, without the client\'s words', () => {
    assert.equal(companyRefusal(bankReport(), mortgageNoBank, false, BANKS), null);
    assert.equal(companyRefusal(bankReport(), mortgageNoBank, true, BANKS), null);
  });

  it('a mortgage item of the same bank takes the bank file; one of another bank never does', () => {
    assert.equal(companyRefusal(bankReport(), mortgageDiscount, false, BANKS), null);
    assert.equal(companyRefusal(bankReport(), mortgageMizrahi, false, BANKS), 'companies_differ');
    assert.equal(companyRefusal(bankReport(), mortgageMizrahi, true, BANKS), 'companies_differ');
  });

  it('another item that names no company still refuses the bank file: the types differ', () => {
    assert.equal(companyRefusal(bankReport(), securitiesNoCompany, false, BANKS), 'type_differs');
  });

  it('a bank file already filed under the bank item is still tied to the mortgage item of the same bank', () => {
    const filed = bankReport({ client_document_id: 'd-bank' });
    const fileById = new Map([['f-bank', filed]]);
    const pairs = [
      { file_id: 'f-bank', document_id: 'd-bank', evidence: null },
      { file_id: 'f-bank', document_id: 'd-mort-disc', evidence: null },
    ];
    const applicable = applicableFilePairs(pairs, fileById, new Set(['d-bank', 'd-mort-disc']));
    assert.deepEqual(applicable, pairs);
    const result = filterPairsByCompany(applicable, fileById, [bankItem, mortgageDiscount], BANKS);
    assert.deepEqual(result.allowed, pairs);
    assert.deepEqual(result.refused, []);
  });

  it('a mortgage row created in this cycle does not take the bank file: that rule is unchanged', () => {
    const fileById = new Map([['f-bank', bankReport()]]);
    const result = assignFilesToNewRows([{ row: { ...mortgageDiscount, status: 'pending' }, fileIds: ['f-bank'] }], fileById, BANKS);
    assert.deepEqual(result.pairs, []);
    assert.deepEqual(result.refused, [{ file_id: 'f-bank', document_id: 'd-mort-disc', reason: 'type_differs' }]);
  });
});

describe('filterPairsByCompany', () => {
  it('splits the planner\'s pairs into allowed and refused', () => {
    const files = new Map([
      ['f1', file('f1')],
      ['f2', file('f2', {}, { issuer_name: 'קרן ההנדסאים' })],
    ]);
    const quote = { message_id: 'm', quote: 'q' };
    const result = filterPairsByCompany(
      [
        { file_id: 'f1', document_id: 'd-harel', evidence: null },
        { file_id: 'f1', document_id: 'd-alt', evidence: quote },
        { file_id: 'f1', document_id: 'd-small', evidence: null },
        { file_id: 'f2', document_id: 'd-small', evidence: null },
        { file_id: 'f2', document_id: 'd-small', evidence: quote },
        { file_id: 'f1', document_id: 'd-car', evidence: null },
      ],
      files,
      [altshuler, harel, smallFund, vehicle],
      TABLE,
    );
    assert.deepEqual(
      result.allowed.map((p) => `${p.file_id}:${p.document_id}:${p.evidence !== null}`),
      ['f1:d-harel:false', 'f1:d-small:false', 'f2:d-small:true', 'f1:d-car:false'],
    );
    assert.deepEqual(result.refused, [
      { file_id: 'f1', document_id: 'd-alt', reason: 'companies_differ' },
      { file_id: 'f2', document_id: 'd-small', reason: 'company_unidentified_no_client_quote' },
    ]);
  });
});

describe('assignFilesToNewRows', () => {
  const row = (id: string, over: Partial<{ name: string; type_key: string | null; status: string }> = {}) =>
    ({ id, name: harel.name, type_key: 'study_fund', status: 'pending', ...over }) as never;

  it('attaches a waiting file of the same type and company to the new row', () => {
    const result = assignFilesToNewRows([{ row: row('new-1'), fileIds: ['f1'] }], new Map([['f1', file('f1')]]), TABLE);
    assert.deepEqual(result, { pairs: [{ file_id: 'f1', document_id: 'new-1' }], refused: [] });
  });

  it('the row\'s own evidence covers an unidentified company, never two different ones', () => {
    const files = new Map([['f1', file('f1')]]);
    assert.equal(assignFilesToNewRows([{ row: row('n', { name: smallFund.name }), fileIds: ['f1'] }], files, TABLE).pairs.length, 1);
    assert.deepEqual(assignFilesToNewRows([{ row: row('n', { name: altshuler.name }), fileIds: ['f1'] }], files, TABLE).refused, [
      { file_id: 'f1', document_id: 'n', reason: 'companies_differ' },
    ]);
  });

  it('refuses each unfit file with its reason, and the row is then simply created as waiting', () => {
    const files = new Map<string, ClientFileRow>([
      ['split', file('split', { analysis_status: 'split', analysis: null })],
      ['blurry', file('blurry', {}, { legible: false })],
      ['injected', file('injected', {}, { injection_suspected: true })],
      ['pending', file('pending', { analysis_status: 'pending', analysis: null })],
      ['attached', file('attached', { client_document_id: 'other' })],
      ['bank', file('bank', {}, { document_type: 'bank_balance' })],
    ]);
    const reasonFor = (fileId: string) =>
      assignFilesToNewRows([{ row: row('n'), fileIds: [fileId] }], files, TABLE).refused.map((r) => r.reason);
    assert.deepEqual(reasonFor('missing'), ['unknown_file']);
    assert.deepEqual(reasonFor('split'), ['split_parent']);
    assert.deepEqual(reasonFor('blurry'), ['not_verified_legible']);
    assert.deepEqual(reasonFor('injected'), ['not_verified_legible']);
    assert.deepEqual(reasonFor('pending'), ['not_verified_legible']);
    assert.deepEqual(reasonFor('attached'), ['already_attached']);
    assert.deepEqual(reasonFor('bank'), ['type_differs']);
    assert.deepEqual(
      assignFilesToNewRows([{ row: row('n', { status: 'claimed' }), fileIds: ['attached'] }], files, TABLE).refused.map((r) => r.reason),
      ['row_not_pending'],
    );
  });

  it('one file goes to one row only: the first that names it', () => {
    const result = assignFilesToNewRows(
      [
        { row: row('new-1'), fileIds: ['f1'] },
        { row: row('new-2'), fileIds: ['f1'] },
      ],
      new Map([['f1', file('f1')]]),
      TABLE,
    );
    assert.deepEqual(result.pairs, [{ file_id: 'f1', document_id: 'new-1' }]);
    assert.deepEqual(result.refused, [{ file_id: 'f1', document_id: 'new-2', reason: 'file_already_taken' }]);
  });
});

describe('paperRefusal (openspec document-papers)', () => {
  const contract = { id: 'd-contract', name: 'חוזה רכישה — דינוביץ 47', type_key: 'real_estate', paper_key: 'purchase_contract' };
  const oldContract = { id: 'd-old', name: 'חוזה רכישה — הרצל 5', type_key: 'real_estate', paper_key: null };
  const property = (paper: string | null) => file('f-re', {}, { document_type: 'real_estate', issuer_name: null, document_paper: paper });

  it('lets a file of the item\'s paper through and refuses another paper or no paper', () => {
    assert.equal(paperRefusal(property('purchase_contract'), contract), null);
    assert.equal(paperRefusal(property('tabu_extract'), contract), 'paper_differs');
    assert.equal(paperRefusal(property(null), contract), 'paper_differs');
  });

  it('never refuses a tie to an item without a paper', () => {
    assert.equal(paperRefusal(property('tabu_extract'), oldContract), null);
    assert.equal(paperRefusal(file('f'), harel), null);
  });

  it('filterPairsByCompany refuses a pair whose papers differ before the company check', () => {
    const fileById = new Map([['f-re', property('tabu_extract')]]);
    const { allowed, refused } = filterPairsByCompany(
      [{ file_id: 'f-re', document_id: 'd-contract', evidence: null }],
      fileById,
      [contract],
      TABLE,
    );
    assert.deepEqual(allowed, []);
    assert.deepEqual(refused, [{ file_id: 'f-re', document_id: 'd-contract', reason: 'paper_differs' }]);
  });

  it('assignFilesToNewRows refuses a named file of another paper and takes one of the right paper', () => {
    const fileById = new Map([
      ['f-tabu', property('tabu_extract')],
      ['f-contract', file('f-contract', {}, { document_type: 'real_estate', issuer_name: null, document_paper: 'purchase_contract' })],
    ]);
    const row = { id: 'd-new', name: 'חוזה רכישה — דינוביץ 47', type_key: 'real_estate', paper_key: 'purchase_contract', status: 'pending' as const };
    const result = assignFilesToNewRows([{ row, fileIds: ['f-tabu', 'f-contract'] }], fileById, TABLE);
    assert.deepEqual(result.refused, [{ file_id: 'f-tabu', document_id: 'd-new', reason: 'paper_differs' }]);
    assert.deepEqual(result.pairs, [{ file_id: 'f-contract', document_id: 'd-new' }]);
  });
});

describe('decideCollectOrClaim', () => {
  const pendingIds = new Set(['d-bank']);
  const none = new Map<string, string>();
  const decide = (over: Partial<Parameters<typeof decideCollectOrClaim>[0]>, files: ClientFileRow[]) =>
    decideCollectOrClaim({
      markedIds: [],
      pendingIds,
      pairs: [],
      refusedTies: [],
      files,
      fileById: new Map(files.map((f) => [f.id, f])),
      rejectedFileByDocument: none,
      ...over,
    });

  it('a tie alone collects the row when the classifier matched the file to it', () => {
    const f = file('f-bank', {}, { matched_document_id: 'd-bank', document_type: 'bank_balance' });
    const result = decide({ pairs: [{ file_id: 'f-bank', document_id: 'd-bank' }] }, [f]);
    assert.deepEqual(result, { newlyCollected: ['d-bank'], newlyClaimed: [], alreadyRejected: [] });
  });

  it('a tie alone collects the row on a readable file the classifier did not match', () => {
    const result = decide({ pairs: [{ file_id: 'f-bank', document_id: 'd-bank' }] }, [file('f-bank')]);
    assert.deepEqual(result.newlyCollected, ['d-bank']);
  });

  it('a tie alone never claims: an unanalysed file leaves the row pending', () => {
    const f = file('f-bank', { analysis_status: 'pending', analysis: null });
    const result = decide({ pairs: [{ file_id: 'f-bank', document_id: 'd-bank' }] }, [f]);
    assert.deepEqual(result, { newlyCollected: [], newlyClaimed: [], alreadyRejected: [] });
  });

  it('a mark with no file claims the row; a mark whose tie was refused leaves it pending', () => {
    assert.deepEqual(decide({ markedIds: ['d-bank'] }, []).newlyClaimed, ['d-bank']);
    assert.deepEqual(decide({ markedIds: ['d-bank'], refusedTies: [{ document_id: 'd-bank' }] }, []).newlyClaimed, []);
  });

  it('a row that is not pending is left alone', () => {
    const f = file('f-bank', {}, { matched_document_id: 'd-done' });
    const result = decide({ pairs: [{ file_id: 'f-bank', document_id: 'd-done' }], markedIds: ['d-done'] }, [f]);
    assert.deepEqual(result, { newlyCollected: [], newlyClaimed: [], alreadyRejected: [] });
  });

  it('a tie alone does not collect again the file the check already rejected for the row', () => {
    const f = file('f-bank', { client_document_id: 'd-bank' }, { matched_document_id: 'd-bank' });
    const rejected = new Map([['d-bank', 'f-bank']]);
    const again = decide({ pairs: [{ file_id: 'f-bank', document_id: 'd-bank' }], rejectedFileByDocument: rejected }, [f]);
    assert.deepEqual(again, { newlyCollected: [], newlyClaimed: [], alreadyRejected: ['d-bank'] });
    // A corrected file tied to the same row is collected and checked.
    const fixed = file('f-new', {}, { matched_document_id: 'd-bank' });
    const next = decide({ pairs: [{ file_id: 'f-new', document_id: 'd-bank' }], rejectedFileByDocument: rejected }, [f, fixed]);
    assert.deepEqual(next, { newlyCollected: ['d-bank'], newlyClaimed: [], alreadyRejected: [] });
  });
});

// openspec `document-fetch`, "A downloaded file that code does not recognise is
// kept and attached to no item": the platform stored the file with the status
// `not_needed`, with no analysis and no item. The agent is told not to tie it;
// when it tries, the existing attach rules already refuse.
describe('a downloaded file that code did not recognise cannot be attached by the agent', () => {
  const unrecognised = (): ClientFileRow => ({ ...file('f-fetched'), analysis_status: 'not_needed', analysis: null, client_document_id: null });

  it('a new item named with the file does not take it', () => {
    const f = unrecognised();
    const row = { id: 'd-new', name: 'אישור להצהרת הון — קרן השתלמות בהראל', type_key: 'study_fund', status: 'pending' as const, paper_key: null };
    const result = assignFilesToNewRows([{ row, fileIds: ['f-fetched'] }], new Map([[f.id, f]]), TABLE);
    assert.deepEqual(result.pairs, []);
    assert.deepEqual(result.refused, [{ file_id: 'f-fetched', document_id: 'd-new', reason: 'not_verified_legible' }]);
  });

  it('a tie of the file to a waiting item does not mark the item as received', () => {
    const f = unrecognised();
    const result = decideCollectOrClaim({
      markedIds: [],
      pendingIds: new Set(['d-harel']),
      pairs: [{ file_id: 'f-fetched', document_id: 'd-harel' }],
      refusedTies: [],
      files: [f],
      fileById: new Map([[f.id, f]]),
      rejectedFileByDocument: new Map(),
    });
    assert.deepEqual(result, { newlyCollected: [], newlyClaimed: [], alreadyRejected: [] });
  });
});
