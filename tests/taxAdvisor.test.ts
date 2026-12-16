import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { thankYouText } from '../src/agents/annualReport/questionMessage.js';
import { matchTaxAdvisor, readTaxAdvisor } from '../src/agents/declarationOfCapital/taxAdvisor.js';

const person = { name: 'דנה לוי', email: 'Dana@Office.co.il', mondayUserId: '42' };

test('the accountant\'s own email matches first', () => {
  const stored = matchTaxAdvisor(person, 'dana@office.co.il', { id: 's1', email: 'dana@office.co.il' });
  assert.equal(stored.match, 'accountant');
  assert.equal(stored.staff_id, undefined);
  assert.equal(stored.email, 'Dana@Office.co.il');
});

test('a staff row matches in another letter case and carries its id', () => {
  const stored = matchTaxAdvisor(person, 'boss@office.co.il', { id: 's1', email: 'dana@office.co.il' });
  assert.deepEqual(stored, { name: 'דנה לוי', email: 'Dana@Office.co.il', monday_user_id: '42', match: 'staff', staff_id: 's1' });
});

test('a person on no list is unmatched but kept by name and email', () => {
  const stored = matchTaxAdvisor(person, 'boss@office.co.il', null);
  assert.equal(stored.match, 'none');
  assert.equal(stored.name, 'דנה לוי');
});

test('no email (token without users:read) is unmatched by name only', () => {
  const stored = matchTaxAdvisor({ ...person, email: null }, 'dana@office.co.il', { id: 's1', email: 'dana@office.co.il' });
  assert.deepEqual(stored, { name: 'דנה לוי', email: null, monday_user_id: '42', match: 'none' });
});

test('the phone monday holds is stored and read back; without one the field is absent', () => {
  const stored = matchTaxAdvisor({ ...person, phone: ' 050-1234567 ' }, 'dana@office.co.il', null);
  assert.equal(stored.phone, '050-1234567');
  assert.deepEqual(readTaxAdvisor({ tax_advisor: stored }), stored);
  for (const phone of [null, '', undefined]) assert.equal('phone' in matchTaxAdvisor({ ...person, phone }, 'dana@office.co.il', null), false);
});

test('the thank-you names the advisor with the ways monday holds, and leaves out what is missing', () => {
  const advisor = { name: 'דנה לוי', email: 'dana@office.co.il', phone: '050-1234567', monday_user_id: '42', match: 'staff' };
  const text = (fields: Record<string, unknown>): string => thankYouText({ agent_fields: fields });
  assert.match(text({ tax_advisor: advisor }), /דנה לוי\. אפשר לפנות אליה במייל dana@office\.co\.il או בוואטסאפ 050-1234567\.$/);
  assert.match(text({ tax_advisor: { ...advisor, phone: undefined } }), /במייל dana@office\.co\.il\.$/);
  assert.match(text({ tax_advisor: { ...advisor, phone: undefined, email: null } }), /היא דנה לוי\.$/);
  assert.equal(text({}), 'תודה רבה, קיבלנו את התשובות. בהמשך נשלח לך רשימה של המסמכים שנצטרך לדוח.');
});

test('readTaxAdvisor tolerates missing or malformed values', () => {
  assert.equal(readTaxAdvisor({}), null);
  assert.equal(readTaxAdvisor({ tax_advisor: 'דנה' }), null);
  assert.deepEqual(readTaxAdvisor({ tax_advisor: { name: 'דנה', monday_user_id: '42', match: 'weird' } }), {
    name: 'דנה',
    email: null,
    monday_user_id: '42',
    match: 'none',
  });
});
