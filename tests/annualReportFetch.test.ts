import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fetchedTargetRow, planFetchedRows } from '../src/agents/declarationOfCapital/documentFetch/fetchedRows.js';
import { getProviderSpec, listProviderSpecs } from '../src/agents/declarationOfCapital/documentFetch/providers.js';
import { catalogSeedRows } from '../src/agents/declarationOfCapital/catalog.js';
import { institutionLabelHe } from '../src/agents/declarationOfCapital/institutions.js';
import { rowCompanyUnknown } from '../src/agents/declarationOfCapital/companyClarification.js';
import { ANNUAL_REPORT_DOCUMENT_CATALOG } from '../src/agents/annualReport/catalog.js';
import type { FetchedDocument } from '../src/agents/declarationOfCapital/documentFetch/types.js';
import type { ClientDocumentRow, DocumentStatus } from '../src/db/types.js';

// openspec `annual-report-agent`, "Website downloads": the fetch providers
// find a list item by its NAME, so the annual report item names carry the
// words the providers look for, and a downloaded fund report lands on the
// annual report's own fund types.

const SEEDED = catalogSeedRows(2025, ANNUAL_REPORT_DOCUMENT_CATALOG);
const seededName = (typeKey: string): string => SEEDED.find((r) => r.typeKey === typeKey)!.name;
const FUND_SITES = listProviderSpecs().filter((s) => s.id !== 'israel_tax_authority');

let seq = 0;
const row = (name: string, typeKey: string | null, status: DocumentStatus): ClientDocumentRow => ({
  id: `row-${++seq}`,
  client_id: 'c1',
  name,
  description: null,
  status,
  type_key: typeKey,
  paper_key: null,
  verification: null,
  resolution_evidence: null,
  replaced_by: null,
  created_at: new Date(),
  updated_at: new Date(),
});

describe('annual report items and the download sites', () => {
  it('the tax authority matches the two Form 106 items (employer, pension payer) and no other seeded item', () => {
    const tax = getProviderSpec('israel_tax_authority');
    const matched = SEEDED.filter((r) => tax.documents.some((d) => d.matchesRequiredDocument({ name: r.name }))).map((r) => r.typeKey);
    assert.deepEqual(matched, ['ar_form_106', 'ar_pension_106']);
    // An instance named after its employer still matches.
    assert.ok(tax.documents.some((d) => d.matchesRequiredDocument({ name: 'טופס 106 לשנת 2025 - אינטל' })));
  });

  it('no fund site matches a seeded item: an item must name its company first', () => {
    for (const site of FUND_SITES) {
      for (const r of SEEDED) {
        assert.equal(site.documents.some((d) => d.matchesRequiredDocument({ name: r.name })), false, `${site.id} / ${r.typeKey}`);
      }
    }
  });

  it('each fund site matches the pension and study fund items of its own company, and nothing else', () => {
    assert.ok(FUND_SITES.length >= 5);
    for (const site of FUND_SITES) {
      const company = institutionLabelHe(site.id);
      const pension = `${seededName('ar_pension_provident')} — ${company}`;
      const study = `${seededName('ar_study_fund')} — ${company}`;
      const kindsOf = (name: string) => site.documents.filter((d) => d.matchesRequiredDocument({ name })).map((d) => d.key);
      if (site.fundPartsFromFile) {
        // A site whose document kinds are its tabs (Altshuler Shaham, openspec
        // `altshuler-fetch`): the seeded pension item names both "גמל" and
        // "פנסיה", so it waits for both tabs; the study fund item for the "גמל" tab only.
        assert.deepEqual(kindsOf(pension), ['pension_annual', 'study_fund_annual'], `${site.id} pension`);
        assert.deepEqual(kindsOf(study), ['study_fund_annual'], `${site.id} study fund`);
      } else {
        // One document kind of the site per item, and not the same one for both.
        assert.equal(kindsOf(pension).length, 1, `${site.id} pension`);
        assert.equal(kindsOf(study).length, 1, `${site.id} study fund`);
        assert.notEqual(kindsOf(pension)[0], kindsOf(study)[0], site.id);
        assert.match(kindsOf(study)[0]!, /study/, site.id);
      }
      // The other items of the list, even with the company's name on them, are not downloadable.
      for (const typeKey of ANNUAL_REPORT_DOCUMENT_CATALOG.map((t) => t.key).filter((k) => k !== 'ar_pension_provident' && k !== 'ar_study_fund')) {
        assert.deepEqual(kindsOf(`${seededName(typeKey)} — ${company}`), [], `${site.id} ${typeKey}`);
      }
      // Another site does not match this company's items.
      for (const other of FUND_SITES.filter((s) => s.id !== site.id)) {
        assert.equal(other.documents.some((d) => d.matchesRequiredDocument({ name: pension })), false, `${other.id} on ${site.id}`);
      }
    }
  });

  it('a seeded fund item names no company, so the agent asks for it first', () => {
    assert.equal(rowCompanyUnknown({ name: seededName('ar_pension_provident'), type_key: 'ar_pension_provident', status: 'pending' }), true);
    assert.equal(rowCompanyUnknown({ name: `${seededName('ar_study_fund')} — הראל`, type_key: 'ar_study_fund', status: 'pending' }), false);
    assert.equal(rowCompanyUnknown({ name: seededName('ar_form_106'), type_key: 'ar_form_106', status: 'pending' }), false);
  });
});

describe('a tax authority download with several Form 106 items', () => {
  const type = getProviderSpec('israel_tax_authority').documents[0]!;
  const form = (employerName: string | null): Pick<FetchedDocument, 'employerName'> => ({ employerName });
  const intel = row('טופס 106 לשנת 2025 - אינטל', 'ar_form_106', 'pending');
  const leumi = row('טופס 106 לשנת 2025 - מיכל, בנק לאומי', 'ar_form_106', 'pending');
  const pension = row('טופס 106 ממשלם קצבה לשנת 2025 - מבטחים', 'ar_pension_106', 'pending');
  const list = [row('חוזה שכירות', 'ar_rental_contract', 'pending'), intel, leumi, pension];

  it('each form goes to the item that names its employer or its pension payer', () => {
    assert.equal(fetchedTargetRow(type, form('אינטל אלקטרוניקה בע"מ'), list)?.id, intel.id);
    assert.equal(fetchedTargetRow(type, form('בנק לאומי לישראל בע"מ'), list)?.id, leumi.id);
    assert.equal(fetchedTargetRow(type, form('מנורה מבטחים פנסיה וגמל בע"מ'), list)?.id, pension.id);
  });

  it('a form whose issuer no item names, or that carries no issuer, goes to the first Form 106 item as before', () => {
    assert.equal(fetchedTargetRow(type, form('גוגל ישראל בע"מ'), list)?.id, intel.id);
    assert.equal(fetchedTargetRow(type, form(null), list)?.id, intel.id);
  });

  it('one Form 106 item takes every form, and a list without one takes none', () => {
    assert.equal(fetchedTargetRow(type, form('גוגל ישראל בע"מ'), [intel])?.id, intel.id);
    assert.equal(fetchedTargetRow(type, form('אינטל'), [list[0]!]), null);
  });

  it('a retired item is not chosen by its name, and two items naming the issuer equally fall back to the first', () => {
    const retired = row('טופס 106 לשנת 2025 - אינטל', 'ar_form_106', 'retired');
    assert.equal(fetchedTargetRow(type, form('אינטל אלקטרוניקה בע"מ'), [leumi, retired])?.id, leumi.id);
    const second = row('טופס 106 לשנת 2025 - אינטל חיפה', 'ar_form_106', 'pending');
    assert.equal(fetchedTargetRow(type, form('אינטל'), [leumi, intel, second])?.id, leumi.id);
  });
});

describe('a take-everything site on an annual report client', () => {
  const phoenix = getProviderSpec('phoenix');
  const study: FetchedDocument = { buffer: Buffer.from('%PDF-'), filename: 'a.pdf', contentType: 'application/pdf', title: 'דוח שנתי 2025', kind: 'study_fund_annual' };
  const annualKey = (key: string): string => ({ pension_provident: 'ar_pension_provident', study_fund: 'ar_study_fund' })[key] ?? key;

  it('a study fund found that was not on the list settles the annual report study fund row', () => {
    const open = row(seededName('ar_study_fund'), 'ar_study_fund', 'unresolved');
    const plans = planFetchedRows(phoenix, [study], [open, row(seededName('ar_form_106'), 'ar_form_106', 'pending')], 2025, annualKey);
    assert.equal(plans.length, 1);
    assert.equal(plans[0]!.catalogTypeKey, 'ar_study_fund');
    assert.equal(plans[0]!.action, 'resolve');
    assert.equal(plans[0]!.targetRowId, open.id);
    assert.ok(plans[0]!.name.startsWith('אישור מס שנתי על הפקדות — קרן השתלמות לשנת 2025 — '));
    // The new row is one the site itself matches, so the files attach to it.
    assert.ok(phoenix.documents.some((d) => d.catalogTypeKey === 'study_fund' && d.matchesRequiredDocument({ name: plans[0]!.name })));
  });

  it('the same delivery for a capital declaration client still creates a study_fund row', () => {
    const open = row('אישור יתרת קרן השתלמות ליום 31.12.2025', 'study_fund', 'unresolved');
    const plans = planFetchedRows(phoenix, [study], [open], 2025);
    assert.equal(plans[0]!.catalogTypeKey, 'study_fund');
  });

  it('without the mapping an annual report list has no row of the capital type, so nothing is created', () => {
    const open = row(seededName('ar_study_fund'), 'ar_study_fund', 'unresolved');
    assert.deepEqual(planFetchedRows(phoenix, [study], [open], 2025), []);
  });
});
