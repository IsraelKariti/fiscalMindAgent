import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { idNumberForDisplay } from '../web/src/format.js';
import { normalizeIdNumber } from '../src/agents/declarationOfCapital/verifyChecks.js';

// openspec `client-details-identifiers`: the ID chip on the details tab.

test('a full 9-digit id is shown as stored', () => {
  assert.equal(idNumberForDisplay('066201234'), '066201234');
});

test('a dropped leading zero is put back', () => {
  assert.equal(idNumberForDisplay('66201234'), '066201234');
  assert.equal(idNumberForDisplay('1234567'), '001234567');
});

test('only the digits are kept', () => {
  assert.equal(idNumberForDisplay('06620-1234'), '066201234');
  assert.equal(idNumberForDisplay(' 066 201 234 '), '066201234');
});

test('a value longer than 9 digits is left as it is', () => {
  assert.equal(idNumberForDisplay('1234567890'), '1234567890');
});

test('no digit means no chip value', () => {
  assert.equal(idNumberForDisplay(''), '');
  assert.equal(idNumberForDisplay('אין'), '');
  assert.equal(idNumberForDisplay(undefined), '');
  assert.equal(idNumberForDisplay(null), '');
});

test('the web rule is the same as the server rule', () => {
  for (const raw of ['066201234', '66201234', '06620-1234', '1234567890', '0001234567890', '', 'x', '000']) {
    assert.equal(idNumberForDisplay(raw), normalizeIdNumber(raw), raw);
  }
});
