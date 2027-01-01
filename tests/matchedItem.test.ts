import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { classificationDocumentLines } from '../src/agents/declarationOfCapital/promptValues/classificationDocumentLines.js';
import { matchedItemOf } from '../web/src/components/matchedItem.js';

const BANK_ID = '11111111-1111-4111-8111-111111111111';
const FUND_ID = '22222222-2222-4222-8222-222222222222';
const BANK_NAME = 'אישור יתרות בנק פפר ליום 31.12.2025';
// A name that holds " — " itself: the line is shown whole, never cut at the dash.
const FUND_NAME = 'אישור יתרת קרן השתלמות — הראל';

// The list lines exactly as the file_classification call writes them, inside a longer instruction text.
const lines = classificationDocumentLines(
  [
    { id: BANK_ID, name: BANK_NAME, description: 'אישור יתרות רשמי מהבנק', type_key: 'bank_balance' },
    { id: FUND_ID, name: FUND_NAME, description: 'דוח שנתי לעמית', type_key: 'study_fund' },
  ],
  2025,
  'תלוי-תאריך: חייב לשקף את המצב ליום 31.12.{{tax_year}}',
);
const SYSTEM = `הוראות לזיהוי הקובץ.\n\nרשימת המסמכים:\n${lines}\n\nסוף ההוראות.`;

const answer = (matched: unknown): string => JSON.stringify({ document_kind: 'אישור יתרות', matched_document_id: matched, legible: true });

describe('matchedItemOf: the item a file_classification answer matched', () => {
  it('the answer names an item of the list: its id and its line, without the id marker', () => {
    const found = matchedItemOf('file_classification', SYSTEM, answer(BANK_ID));
    assert.ok(found && found.kind === 'item');
    assert.equal(found.id, BANK_ID);
    assert.ok(found.line.startsWith(`${BANK_NAME} — אישור יתרות רשמי מהבנק`));
    assert.ok(!found.line.includes('[id:'));
    assert.equal(`[id: ${BANK_ID}] ${found.line}`, lines.split('\n')[0]);
  });

  it('only the one item: the line of the other item is not in it', () => {
    const found = matchedItemOf('file_classification', SYSTEM, answer(BANK_ID));
    assert.ok(found && found.kind === 'item');
    assert.ok(!found.line.includes(FUND_NAME));
    assert.ok(!found.line.includes(FUND_ID));
  });

  it('a name that holds a dash is kept whole', () => {
    const found = matchedItemOf('file_classification', SYSTEM, answer(FUND_ID));
    assert.ok(found && found.kind === 'item');
    assert.ok(found.line.startsWith(`${FUND_NAME} — דוח שנתי לעמית`));
  });

  it('the answer names no item', () => {
    assert.deepEqual(matchedItemOf('file_classification', SYSTEM, answer(null)), { kind: 'none' });
    assert.deepEqual(matchedItemOf('file_classification', SYSTEM, answer('')), { kind: 'none' });
  });

  it('the answer names an id the list does not hold', () => {
    const other = '00000000-0000-0000-0000-000000000000';
    assert.deepEqual(matchedItemOf('file_classification', SYSTEM, answer(other)), { kind: 'unknown', id: other });
    // A request with no instructions recorded: the id cannot be in a list.
    assert.deepEqual(matchedItemOf('file_classification', null, answer(BANK_ID)), { kind: 'unknown', id: BANK_ID });
  });

  it('an id that only appears inside a line, not at its start, is not a match', () => {
    const system = `ראה את הפריט [id: ${BANK_ID}] למעלה.`;
    assert.deepEqual(matchedItemOf('file_classification', system, answer(BANK_ID)), { kind: 'unknown', id: BANK_ID });
  });

  it('a call of another stage shows nothing', () => {
    assert.equal(matchedItemOf('planner', SYSTEM, answer(BANK_ID)), null);
    assert.equal(matchedItemOf('file_content_extraction', SYSTEM, answer(BANK_ID)), null);
  });

  it('no answer, or an answer that is not one JSON object, shows nothing', () => {
    assert.equal(matchedItemOf('file_classification', SYSTEM, null), null);
    assert.equal(matchedItemOf('file_classification', SYSTEM, '   '), null);
    assert.equal(matchedItemOf('file_classification', SYSTEM, 'the model wrote plain text'), null);
    assert.equal(matchedItemOf('file_classification', SYSTEM, JSON.stringify([{ matched_document_id: BANK_ID }])), null);
    assert.equal(matchedItemOf('file_classification', SYSTEM, 'null'), null);
  });

  it('an answer without the key, or with a value that is not a text, shows nothing', () => {
    assert.equal(matchedItemOf('file_classification', SYSTEM, JSON.stringify({ document_kind: 'x' })), null);
    assert.equal(matchedItemOf('file_classification', SYSTEM, answer(42)), null);
  });
});

describe('matchedItemOf: the name of the matched item, by its id', () => {
  const NAMES = { [BANK_ID]: BANK_NAME, [FUND_ID]: FUND_NAME };

  it('the name of the id is returned, and the sent line starts with it', () => {
    const found = matchedItemOf('file_classification', SYSTEM, answer(BANK_ID), NAMES);
    assert.ok(found && found.kind === 'item');
    assert.equal(found.name, BANK_NAME);
    assert.equal(found.nameAsSent, true);
    // The line itself is still whole.
    assert.equal(`[id: ${BANK_ID}] ${found.line}`, lines.split('\n')[0]);
  });

  it('a name that holds a dash is returned whole', () => {
    const found = matchedItemOf('file_classification', SYSTEM, answer(FUND_ID), NAMES);
    assert.ok(found && found.kind === 'item');
    assert.equal(found.name, FUND_NAME);
    assert.equal(found.nameAsSent, true);
  });

  it('an item renamed after the call: the name of today, and the line does not start with it', () => {
    const renamed = { ...NAMES, [BANK_ID]: `${BANK_NAME} — הראל` };
    const found = matchedItemOf('file_classification', SYSTEM, answer(BANK_ID), renamed);
    assert.ok(found && found.kind === 'item');
    assert.equal(found.name, `${BANK_NAME} — הראל`);
    assert.equal(found.nameAsSent, false);
    assert.ok(found.line.startsWith(`${BANK_NAME} — אישור יתרות רשמי מהבנק`));
  });

  it('no name known: no map, an id the map does not hold, a blank name', () => {
    const cases: (Record<string, string> | null | undefined)[] = [undefined, null, {}, { [FUND_ID]: FUND_NAME }, { [BANK_ID]: '   ' }];
    for (const names of cases) {
      const found = matchedItemOf('file_classification', SYSTEM, answer(BANK_ID), names);
      assert.ok(found && found.kind === 'item');
      assert.equal(found.name, null);
      assert.equal(found.nameAsSent, false);
    }
  });

  it('an id that is a key of every object is not read as a name', () => {
    const system = `${SYSTEM}\n[id: constructor] פריט לדוגמה`;
    const found = matchedItemOf('file_classification', system, answer('constructor'), NAMES);
    assert.ok(found && found.kind === 'item');
    assert.equal(found.name, null);
  });

  it('the other two cases do not change when names are passed', () => {
    const other = '00000000-0000-0000-0000-000000000000';
    assert.deepEqual(matchedItemOf('file_classification', SYSTEM, answer(null), NAMES), { kind: 'none' });
    // An id the request does not hold gets no name, also when the client has an item of that id.
    assert.deepEqual(matchedItemOf('file_classification', SYSTEM, answer(other), { ...NAMES, [other]: 'פריט אחר' }), { kind: 'unknown', id: other });
  });
});
