import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildDocumentsSection, typeRequirementsReference } from '../src/agents/declarationOfCapital/prompt.js';
import { getCatalogType } from '../src/agents/declarationOfCapital/catalog.js';
import type { ClientDocumentRow } from '../src/db/types.js';

// openspec `slim-not-required-rows`: a document the client does not have stays
// in the REQUIRED DOCUMENTS section (the model reopens it by id and names it in
// the final summary) but carries no description and no type requirements.

const TOKEN = 'tok12345';
const TAX_YEAR = 2025;
const TYPE_LABEL = 'דרישות הסוג';
const STORED = 'תיאור ישן שנשמר בשורה';

const catalogText = (typeKey: string): string => {
  const type = getCatalogType(typeKey);
  assert.ok(type, `catalog type ${typeKey} exists`);
  return type.descriptionHe.replaceAll('{{tax_year}}', String(TAX_YEAR));
};

const row = (overrides: Partial<ClientDocumentRow>): ClientDocumentRow =>
  ({
    id: 'doc-1',
    client_id: 'c1',
    name: 'פוליסת ביטוח תכולה',
    description: null,
    status: 'not_required',
    type_key: 'contents_insurance',
    paper_key: null,
    verification: null,
    resolution_evidence: null,
    created_at: new Date('2026-10-01T00:00:00Z'),
    updated_at: new Date('2026-10-09T00:00:00Z'),
    ...overrides,
  }) as ClientDocumentRow;

/** The one line of the section that belongs to the row with this id. */
const lineOf = (section: string, id: string): string => {
  const line = section.split('\n').find((l) => l.startsWith(`[id: ${id}]`));
  assert.ok(line, `the section lists row ${id}`);
  return line;
};

describe('REQUIRED DOCUMENTS: a document the client does not have', () => {
  it('prints id, name and status only when the description equals the catalog text', () => {
    const doc = row({ description: catalogText('contents_insurance') });
    const section = buildDocumentsSection(TOKEN, [doc], TAX_YEAR);
    assert.equal(lineOf(section, 'doc-1'), '[id: doc-1] פוליסת ביטוח תכולה | status: not_required');
  });

  it('prints neither the stored description nor the type requirements when the description drifted', () => {
    const doc = row({ id: 'doc-study', name: 'אישור יתרת קרן השתלמות', type_key: 'study_fund', description: STORED });
    const line = lineOf(buildDocumentsSection(TOKEN, [doc], TAX_YEAR), 'doc-study');
    assert.equal(line, '[id: doc-study] אישור יתרת קרן השתלמות | status: not_required');
    assert.ok(!line.includes(STORED));
    assert.ok(!line.includes(TYPE_LABEL));
  });

  it('stays in the list next to the other rows', () => {
    const section = buildDocumentsSection(TOKEN, [row({}), row({ id: 'doc-2', status: 'pending', description: STORED })], TAX_YEAR);
    assert.ok(section.includes('[id: doc-1]'));
    assert.ok(section.includes('[id: doc-2]'));
  });
});

// openspec `planner-static-type-requirements`: the paragraph itself is in the
// DOCUMENT TYPE REQUIREMENTS section; the row points to its type's entry.
describe('REQUIRED DOCUMENTS: other statuses keep their description and point to the type requirements', () => {
  for (const status of ['pending', 'unresolved', 'approved'] as const) {
    it(`a ${status} row with a drifted description prints the description and the reference, not the paragraph`, () => {
      const doc = row({ status, description: STORED });
      const line = lineOf(buildDocumentsSection(TOKEN, [doc], TAX_YEAR), 'doc-1');
      assert.ok(line.includes(STORED));
      assert.ok(line.endsWith(`| ${typeRequirementsReference('contents_insurance')}`));
      assert.ok(line.includes(`${TYPE_LABEL}: `));
      assert.ok(!line.includes(catalogText('contents_insurance')));
    });
  }

  it('two rows of one type carry the same reference', () => {
    const section = buildDocumentsSection(TOKEN, [row({ status: 'pending', description: STORED }), row({ id: 'doc-2', status: 'pending', description: 'תיאור אחר' })], TAX_YEAR);
    const reference = typeRequirementsReference('contents_insurance');
    assert.ok(lineOf(section, 'doc-1').includes(reference));
    assert.ok(lineOf(section, 'doc-2').includes(reference));
    assert.ok(!section.includes(catalogText('contents_insurance')));
  });

  it('a pending row whose description equals the catalog text prints it once, with no type requirements', () => {
    const doc = row({ status: 'pending', description: catalogText('contents_insurance') });
    const line = lineOf(buildDocumentsSection(TOKEN, [doc], TAX_YEAR), 'doc-1');
    assert.ok(line.includes(catalogText('contents_insurance')));
    assert.ok(!line.includes(TYPE_LABEL));
  });
});
