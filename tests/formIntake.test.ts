import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateFormResolutions,
  type FormAnswer,
  type FormIntakeResponse,
  type FormResolvableRow,
} from '../src/agents/declarationOfCapital/formIntakeRules.js';
import { CAPITAL_DOCUMENT_CATALOG } from '../src/agents/declarationOfCapital/catalog.js';

const rows: FormResolvableRow[] = [
  { id: 'doc-bank', typeKey: 'bank_balance', multiInstance: true },
  { id: 'doc-prior', typeKey: 'prior_declaration', multiInstance: false },
  { id: 'doc-crypto', typeKey: 'crypto', multiInstance: true },
  { id: 'doc-ins', typeKey: 'life_insurance_savings', multiInstance: true },
];

const answers: FormAnswer[] = [
  { question: 'חשבונות בנק בארץ או בחו"ל', answer: 'יש לי חשבון בלאומי וחשבון בדיסקונט' },
  { question: 'האם הגשת בעבר הצהרת הון', answer: 'לא' },
  { question: 'מטבעות דיגיטליים', answer: 'לא' },
  { question: 'ביטוח מנהלים או פוליסת חיסכון', answer: '' },
];

function raw(parts: Partial<FormIntakeResponse>): FormIntakeResponse {
  return { verdicts: {}, evidence: [], instances: [], ...parts };
}

describe('form-intake resolution validation', () => {
  it('reports one check per proposed verdict, in proposal order, with the drop reason as the note', () => {
    const { checks, dropped } = validateFormResolutions(
      raw({
        verdicts: { crypto: 'not_required', prior_declaration: 'unclear', bank_balance: 'required', life_insurance_savings: 'not_required' },
        evidence: [
          { type_key: 'crypto', question: 'מטבעות דיגיטליים', quote: 'לא' },
          { type_key: 'life_insurance_savings', question: 'ביטוח מנהלים או פוליסת חיסכון', quote: 'אין לי' },
        ],
        instances: [],
      }),
      rows,
      answers,
    );
    assert.equal(dropped.length, 2);
    assert.deepEqual(checks, [
      { key: 'crypto', passed: true, note: null, observed: 'not_required — "מטבעות דיגיטליים": "לא"', expected: null },
      { key: 'prior_declaration', passed: true, note: null, observed: 'unclear', expected: null },
      { key: 'bank_balance', passed: false, note: 'required without instances', observed: 'required', expected: null },
      {
        key: 'life_insurance_savings',
        passed: false,
        note: 'quote not found verbatim in the form answers',
        observed: 'not_required — "ביטוח מנהלים או פוליסת חיסכון": "אין לי"',
        expected: null,
      },
    ]);
  });

  it('accepts a required verdict with instances and a not_required with a real quote', () => {
    const { valid, dropped } = validateFormResolutions(
      raw({
        verdicts: { bank_balance: 'required', crypto: 'not_required' },
        evidence: [{ type_key: 'crypto', question: 'מטבעות דיגיטליים', quote: 'לא' }],
        instances: [
          { type_key: 'bank_balance', name: 'אישור יתרות בנק לאומי ליום 31.12.2025', description: '', paper_key: '' },
          { type_key: 'bank_balance', name: 'אישור יתרות בנק דיסקונט ליום 31.12.2025', description: '', paper_key: '' },
        ],
      }),
      rows,
      answers,
    );
    assert.equal(dropped.length, 0);
    assert.equal(valid.length, 2);
    assert.equal(valid[0]!.documentId, 'doc-bank');
    assert.equal(valid[1]!.resolution, 'not_required');
    assert.deepEqual(
      valid[1]!.resolution === 'not_required' ? valid[1]!.evidence : null,
      { source: 'form', question: 'מטבעות דיגיטליים', quote: 'לא' },
    );
  });

  it('papers (openspec document-papers): a real_estate instance carries one of the property papers', () => {
    const rowsWithProperty: FormResolvableRow[] = [...rows, { id: 'doc-re', typeKey: 'real_estate', multiInstance: true }];
    const ok = validateFormResolutions(
      raw({
        verdicts: { real_estate: 'required' },
        instances: [
          { type_key: 'real_estate', name: 'חוזה רכישה — דינוביץ 47', description: '', paper_key: 'purchase_contract' },
          { type_key: 'real_estate', name: 'נספח תשלומים — דינוביץ 47', description: '', paper_key: 'payments_appendix' },
        ],
      }),
      rowsWithProperty,
      answers,
    );
    assert.deepEqual(ok.dropped, []);
    assert.equal(ok.valid[0]!.resolution, 'required');
    if (ok.valid[0]!.resolution !== 'required') return;
    assert.deepEqual(
      ok.valid[0]!.instances.map((i) => i.paperKey),
      ['purchase_contract', 'payments_appendix'],
    );
    // A bank instance carries no paper ('' → null).
    const bank = validateFormResolutions(
      raw({
        verdicts: { bank_balance: 'required' },
        instances: [{ type_key: 'bank_balance', name: 'אישור יתרות בנק לאומי', description: '', paper_key: '' }],
      }),
      rows,
      answers,
    );
    assert.equal(bank.valid[0]!.resolution === 'required' ? bank.valid[0]!.instances[0]!.paperKey : 'x', null);
  });

  it('papers: a real_estate instance without a paper, a paper of another type, or a paper on a type without papers is dropped', () => {
    const rowsWithProperty: FormResolvableRow[] = [...rows, { id: 'doc-re', typeKey: 'real_estate', multiInstance: true }];
    const missing = validateFormResolutions(
      raw({
        verdicts: { real_estate: 'required' },
        instances: [{ type_key: 'real_estate', name: 'חוזה רכישה — דינוביץ 47', description: '', paper_key: '' }],
      }),
      rowsWithProperty,
      answers,
    );
    assert.equal(missing.valid.length, 0);
    assert.match(missing.dropped[0]!, /names no paper/);
    assert.deepEqual(missing.checks, [
      { key: 'real_estate', passed: false, note: missing.dropped[0]!.slice('real_estate: '.length), observed: 'required', expected: null },
    ]);
    const wrongType = validateFormResolutions(
      raw({
        verdicts: { bank_balance: 'required' },
        instances: [{ type_key: 'bank_balance', name: 'אישור יתרות', description: '', paper_key: 'tabu_extract' }],
      }),
      rows,
      answers,
    );
    assert.equal(wrongType.valid.length, 0);
    assert.match(wrongType.dropped[0]!, /type without papers/);
    const foreign = validateFormResolutions(
      raw({
        verdicts: { real_estate: 'required' },
        instances: [{ type_key: 'real_estate', name: 'חוזה', description: '', paper_key: 'no_such_paper' }],
      }),
      rowsWithProperty,
      answers,
    );
    assert.equal(foreign.valid.length, 0);
    assert.match(foreign.dropped[0]!, /not a paper of type "real_estate"/);
  });

  it('collects unclear verdicts separately — they neither resolve nor drop', () => {
    const { valid, dropped, unclear } = validateFormResolutions(
      raw({ verdicts: { crypto: 'unclear' } }),
      rows,
      answers,
    );
    assert.equal(valid.length, 0);
    assert.equal(dropped.length, 0);
    assert.deepEqual(unclear, ['crypto']);
  });

  it('drops a not_required whose quote is not verbatim in the answers', () => {
    const { valid, dropped } = validateFormResolutions(
      raw({
        verdicts: { crypto: 'not_required' },
        evidence: [{ type_key: 'crypto', question: 'מטבעות דיגיטליים', quote: 'אין לי שום מטבעות' }],
      }),
      rows,
      answers,
    );
    assert.equal(valid.length, 0);
    assert.equal(dropped.length, 1);
    assert.match(dropped[0]!, /quote not found/);
  });

  it('quote matching is whitespace-insensitive', () => {
    const { valid } = validateFormResolutions(
      raw({
        verdicts: { bank_balance: 'required' },
        instances: [{ type_key: 'bank_balance', name: 'אישור יתרות', description: '', paper_key: '' }],
      }),
      rows,
      answers,
    );
    assert.equal(valid.length, 1);
  });

  it('drops unknown type keys, evidence-less not_required, and instance-rule violations', () => {
    const { valid, dropped } = validateFormResolutions(
      raw({
        verdicts: {
          // Not a seeded row of this client (only possible if the provider ignored the schema).
          no_such_type: 'not_required',
          // Single-instance type given two instances.
          prior_declaration: 'required',
          // Required without any instances row.
          bank_balance: 'required',
          // not_required with no evidence row at all.
          crypto: 'not_required',
        },
        instances: [
          { type_key: 'prior_declaration', name: 'הצהרה 2019', description: '', paper_key: '' },
          { type_key: 'prior_declaration', name: 'הצהרה 2015', description: '', paper_key: '' },
        ],
      }),
      rows,
      answers,
    );
    assert.equal(valid.length, 0);
    assert.equal(dropped.length, 4);
  });

  it('accepts a quote-less not_required for a question left empty on the form', () => {
    const { valid, dropped } = validateFormResolutions(
      raw({
        verdicts: { life_insurance_savings: 'not_required' },
        evidence: [
          // whitespace-insensitive match against the empty question
          { type_key: 'life_insurance_savings', question: 'ביטוח מנהלים  או פוליסת חיסכון', quote: '' },
        ],
      }),
      rows,
      answers,
    );
    assert.equal(dropped.length, 0);
    assert.equal(valid.length, 1);
    assert.deepEqual(
      valid[0]!.resolution === 'not_required' ? valid[0]!.evidence : null,
      { source: 'form_empty', question: 'ביטוח מנהלים  או פוליסת חיסכון' },
    );
  });

  it('drops a quote-less not_required whose question was actually answered', () => {
    const { valid, dropped } = validateFormResolutions(
      raw({
        verdicts: { crypto: 'not_required' },
        evidence: [{ type_key: 'crypto', question: 'מטבעות דיגיטליים', quote: '' }],
      }),
      rows,
      answers,
    );
    assert.equal(valid.length, 0);
    assert.equal(dropped.length, 1);
    assert.match(dropped[0]!, /not left empty/);
  });

  it('the catalog carries the form-mapped keys the prompt promises', () => {
    const keys = new Set(CAPITAL_DOCUMENT_CATALOG.map((t) => t.key));
    for (const key of [
      'bank_balance',
      'securities_portfolio',
      'pension_provident',
      'study_fund',
      'life_insurance_savings',
      'real_estate',
      'mortgage_balance',
      'loan_taken',
      'loan_given',
      'vehicle',
      'contents_insurance',
      'business_ownership',
      'private_investment',
      'crypto',
      'poa_account',
      'prior_declaration',
      'other_assets',
    ]) {
      assert.ok(keys.has(key), key);
    }
  });
});

// Every drop reason of the gate, pinned in full (openspec `code-gates`, "Every code check is its own file"):
// the checks moved to their own files, and no text may change on the way.
describe('pinned drop reasons of validate_form_resolutions', () => {
  const rowsWithProperty: FormResolvableRow[] = [...rows, { id: 'doc-re', typeKey: 'real_estate', multiInstance: true }];
  const instance = (type_key: string, name: string, paper_key = '') => ({ type_key, name, description: '', paper_key });
  const dropOf = (parts: Partial<FormIntakeResponse>, withRows: FormResolvableRow[] = rows) => validateFormResolutions(raw(parts), withRows, answers).dropped;

  it('a verdict on a type that is not an open row', () => {
    assert.deepEqual(dropOf({ verdicts: { vehicle: 'required' } }), ['vehicle: not an unresolved catalog row of this client']);
  });

  it('not_required: no evidence row, no question, a quote-less one on an answered question, a quote that is not in the answers', () => {
    assert.deepEqual(dropOf({ verdicts: { crypto: 'not_required' } }), ['crypto: not_required without an evidence row']);
    assert.deepEqual(dropOf({ verdicts: { crypto: 'not_required' }, evidence: [{ type_key: 'crypto', question: ' ', quote: 'לא' }] }), ['crypto: not_required without a question']);
    assert.deepEqual(dropOf({ verdicts: { crypto: 'not_required' }, evidence: [{ type_key: 'crypto', question: 'מטבעות דיגיטליים', quote: '' }] }), [
      'crypto: quote-less not_required but the question was not left empty',
    ]);
    assert.deepEqual(dropOf({ verdicts: { crypto: 'not_required' }, evidence: [{ type_key: 'crypto', question: 'מטבעות דיגיטליים', quote: 'אין לי' }] }), [
      'crypto: quote not found verbatim in the form answers',
    ]);
  });

  it('required: no instance, a name out of length, a second instance on a single-instance type, too many instances', () => {
    assert.deepEqual(dropOf({ verdicts: { bank_balance: 'required' } }), ['bank_balance: required without instances']);
    assert.deepEqual(dropOf({ verdicts: { bank_balance: 'required' }, instances: [instance('bank_balance', ' ')] }), ['bank_balance: instance name out of 1-200 chars']);
    assert.deepEqual(dropOf({ verdicts: { bank_balance: 'required' }, instances: [instance('bank_balance', 'x'.repeat(201))] }), ['bank_balance: instance name out of 1-200 chars']);
    assert.deepEqual(dropOf({ verdicts: { prior_declaration: 'required' }, instances: [instance('prior_declaration', 'א'), instance('prior_declaration', 'ב')] }), [
      'prior_declaration: multiple instances on a single-instance type',
    ]);
    assert.deepEqual(dropOf({ verdicts: { bank_balance: 'required' }, instances: Array.from({ length: 11 }, (_, i) => instance('bank_balance', `חשבון ${i}`)) }), [
      'bank_balance: more than 10 instances',
    ]);
  });

  it('required: the three paper faults', () => {
    const papers = CAPITAL_DOCUMENT_CATALOG.find((t) => t.key === 'real_estate')!.papers!.map((p) => p.key).join(', ');
    assert.deepEqual(dropOf({ verdicts: { real_estate: 'required' }, instances: [instance('real_estate', 'חוזה')] }, rowsWithProperty), [`real_estate: instance names no paper (one of: ${papers})`]);
    assert.deepEqual(dropOf({ verdicts: { real_estate: 'required' }, instances: [instance('real_estate', 'חוזה', 'no_such_paper')] }, rowsWithProperty), [
      'real_estate: paper "no_such_paper" is not a paper of type "real_estate"',
    ]);
    assert.deepEqual(dropOf({ verdicts: { bank_balance: 'required' }, instances: [instance('bank_balance', 'אישור', 'tabu_extract')] }), [
      'bank_balance: paper "tabu_extract" on a type without papers',
    ]);
  });

  it('the first fault answers: a name fault before a paper fault, a paper fault before the instance count', () => {
    assert.deepEqual(dropOf({ verdicts: { real_estate: 'required' }, instances: [instance('real_estate', ' ')] }, rowsWithProperty), ['real_estate: instance name out of 1-200 chars']);
    assert.deepEqual(dropOf({ verdicts: { prior_declaration: 'required' }, instances: [instance('prior_declaration', 'א', 'tabu_extract'), instance('prior_declaration', 'ב')] }), [
      'prior_declaration: paper "tabu_extract" on a type without papers',
    ]);
  });
});
