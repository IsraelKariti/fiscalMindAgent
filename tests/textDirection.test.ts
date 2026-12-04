import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { buildDocumentsSection } from '../src/agents/declarationOfCapital/prompt.js';
import type { ClientDocumentRow } from '../src/db/types.js';
import { querySectionsOf } from '../web/src/components/querySections.js';
import { directedLinesOf, directionRunsOf, lineDirectionOf, type DirectionRun } from '../web/src/components/textDirection.js';

// openspec `llm-call-modal-card-text-direction`: each line of the query gets
// its direction from its words, and a piece in the other direction is
// isolated. The text itself never changes.

const DRAFT = '[draft 1] טיוטה שלא נשלחה ללקוח, נכתבה מחדש.';
const HEADER = '[#3] 2026-12-04T10:00:00.000Z | via: whatsapp | FROM: client (inbound) [message id: 9f2a]';
const PAPER = 'נייר: חוזה רכישה (paper_key: purchase_contract)';
const VERIFIED =
  '[document id: 441b1338] אישור יתרות בנק | file just received: [file_id: 7c1d] bank.pdf | result: APPROVED — the document is closed';
const FILE_LINE = '  - [file id: 7c1d] bank.pdf (application/pdf)';
const MORTGAGE =
  '[id: 0cb0b2ae-2c8c-4363-818e-f33400830734] אישור יתרת משכנתא ליום 31.12.2025 — בנק הפועלים | status: pending | דרישות הסוג: אישור יתרת הלוואת משכנתא מהבנק או מהגוף המלווה.';

const isolated = (runs: DirectionRun[]): string[] => runs.filter((r) => r.isolate).map((r) => r.text);
const joined = (runs: DirectionRun[]): string => runs.map((r) => r.text).join('');

const docRow = (over: Partial<ClientDocumentRow>): ClientDocumentRow =>
  ({
    id: '441b1338-3b20-4abb-abb3-15364ac82394',
    client_id: 'c1',
    name: 'אישור יתרות בנק ליום 31.12.2025',
    description: null,
    status: 'not_required',
    type_key: null,
    paper_key: null,
    verification: null,
    resolution_evidence: null,
    created_at: new Date('2026-10-01T00:00:00Z'),
    updated_at: new Date('2026-10-09T00:00:00Z'),
    ...over,
  }) as ClientDocumentRow;

describe('lineDirectionOf', () => {
  it('a Hebrew line that starts with a machine value is right to left', () => {
    assert.equal(lineDirectionOf(DRAFT), 'rtl');
    assert.equal(lineDirectionOf(MORTGAGE), 'rtl');
    assert.equal(lineDirectionOf(PAPER), 'rtl');
  });

  it('an English line is left to right, also with a Hebrew name in it', () => {
    assert.equal(lineDirectionOf(HEADER), 'ltr');
    assert.equal(lineDirectionOf(VERIFIED), 'ltr');
    assert.equal(lineDirectionOf(FILE_LINE), 'ltr');
    assert.equal(lineDirectionOf('Client name on file: ישראל ישראלי'), 'ltr');
  });

  it('the words of a bracket piece are not counted', () => {
    assert.equal(lineDirectionOf('[message id: 9f2a from the client] שלום'), 'rtl');
  });

  it('a line with no word takes the direction of the line before it', () => {
    assert.equal(lineDirectionOf('31.12.2025', 'ltr'), 'ltr');
    assert.equal(lineDirectionOf('31.12.2025', 'rtl'), 'rtl');
    assert.equal(lineDirectionOf('31.12.2025'), 'rtl');
    assert.equal(lineDirectionOf(''), 'rtl');
  });
});

describe('directionRunsOf', () => {
  it('isolates the English pieces of a Hebrew line, each field on its own', () => {
    assert.deepEqual(isolated(directionRunsOf(MORTGAGE, 'rtl')), ['[id: 0cb0b2ae-2c8c-4363-818e-f33400830734]', 'status: pending']);
  });

  it('keeps a balanced bracket pair inside the piece', () => {
    assert.deepEqual(isolated(directionRunsOf(PAPER, 'rtl')), ['(paper_key: purchase_contract)']);
  });

  it('leaves the punctuation of the sentence outside the piece', () => {
    assert.deepEqual(isolated(directionRunsOf('שלחתי את הקובץ bank.pdf.', 'rtl')), ['bank.pdf']);
    assert.deepEqual(isolated(directionRunsOf('שלחתי קובץ (ראו bank.pdf) אתמול', 'rtl')), ['bank.pdf']);
    assert.deepEqual(isolated(directionRunsOf('FROM: לקוח', 'rtl')), ['FROM']);
  });

  it('keeps a bracket piece whole, also when it holds only digits, and a value with its key', () => {
    assert.deepEqual(isolated(directionRunsOf(DRAFT, 'rtl')), ['[draft 1]']);
    assert.deepEqual(isolated(directionRunsOf('קובץ [file_id: 7] התקבל, amount: 5000 בלבד', 'rtl')), ['[file_id: 7]', 'amount: 5000']);
  });

  it('isolates a Hebrew name inside an English line', () => {
    assert.deepEqual(isolated(directionRunsOf(VERIFIED, 'ltr')), ['אישור יתרות בנק']);
    assert.deepEqual(isolated(directionRunsOf('Client name on file: ישראל ישראלי.', 'ltr')), ['ישראל ישראלי']);
  });

  it('a line in one language has no isolated piece', () => {
    assert.deepEqual(directionRunsOf(HEADER, 'ltr'), [{ text: HEADER }]);
    assert.deepEqual(directionRunsOf('שלחתי את האישור מהבנק.', 'rtl'), [{ text: 'שלחתי את האישור מהבנק.' }]);
    assert.deepEqual(directionRunsOf('', 'rtl'), [{ text: '' }]);
  });

  it('never changes the text', () => {
    for (const line of [DRAFT, HEADER, PAPER, VERIFIED, FILE_LINE, MORTGAGE, '31.12.2025', '', '   ']) {
      for (const dir of ['rtl', 'ltr'] as const) assert.equal(joined(directionRunsOf(line, dir)), line);
    }
  });
});

describe('directedLinesOf', () => {
  it('gives each line of a card its own direction', () => {
    const lines = directedLinesOf(`${HEADER}\nשלחתי את האישור מהבנק.\n\n31.12.2025`);
    assert.deepEqual(
      lines.map((l) => l.dir),
      ['ltr', 'rtl', 'rtl', 'rtl'],
    );
  });

  it('keeps the indent of a line', () => {
    const [line] = directedLinesOf(FILE_LINE);
    assert.equal(line!.dir, 'ltr');
    assert.equal(joined(line!.runs), FILE_LINE);
  });

  it('keeps the rows of the real documents section unchanged', () => {
    const text = buildDocumentsSection(
      'e959bbe5',
      [
        docRow({}),
        docRow({
          id: '0cb0b2ae-2c8c-4363-818e-f33400830734',
          name: 'אישור יתרת משכנתא ליום 31.12.2025',
          description: 'בנק הפועלים',
          status: 'pending',
          verification: { passed: false, reasons: ['המסמך אינו ליום 31.12.2025'] } as unknown as ClientDocumentRow['verification'],
        }),
      ],
      2025,
    );
    const section = querySectionsOf(text).find((b) => b.kind === 'section');
    assert.ok(section && section.kind === 'section');
    const rows = section.body.split('\n');
    assert.equal(rows.length, 2);
    const lines = directedLinesOf(section.body);
    assert.deepEqual(
      lines.map((l) => joined(l.runs)),
      rows,
    );
    for (const line of lines) assert.equal(line.dir, 'rtl');
    assert.deepEqual(isolated(lines[0]!.runs), ['[id: 441b1338-3b20-4abb-abb3-15364ac82394]', 'status: not_required']);
    assert.deepEqual(isolated(lines[1]!.runs).slice(0, 2), ['[id: 0cb0b2ae-2c8c-4363-818e-f33400830734]', 'status: pending']);
  });
});
