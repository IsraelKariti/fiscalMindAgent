import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildClientIdentitySection, buildDeadlineSection, buildIntakeSection } from '../src/agents/declarationOfCapital/prompt.js';
import type { ClientRow } from '../src/db/types.js';

// The exact text of the three input blocks whose wording is a text file with
// variables (openspec `admin-agent-type-page`, "Input blocks with a static
// format are fixed texts with variables"). The expected texts were written
// while the wording was still in the code: the move to the files must not
// change one character of what the model receives.

const TOKEN = 'tok123';

const client = (agentFields: Record<string, unknown>, name = 'ניב תמיר'): ClientRow =>
  ({
    id: 'c1',
    user_id: 'u1',
    agent_instance_id: 'a1',
    agent_fields: agentFields,
    name,
    email_address: 'c1@wa.local',
    goal_status: 'open',
    occupation: null,
    phone: '+972501234567',
    wa_phone: '+972501234567',
    paused: false,
    created_at: new Date('2026-09-01T00:00:00Z'),
  }) as unknown as ClientRow;

const block = (name: string, lines: string[]): string => [`--- ${name} [${TOKEN}] ---`, ...lines, `--- END ${name} [${TOKEN}] ---`].join('\n');

describe('CLIENT IDENTITY: the exact text', () => {
  const identity = (lines: string[]) => block('CLIENT IDENTITY', lines);

  it('spouse with a name and an id, both from a document', () => {
    assert.equal(
      buildClientIdentitySection(
        TOKEN,
        client({ marital_status: 'married', spouse: { name: 'מיכל תמיר', id_number: '123456782', name_source: 'document', id_source: 'document' } }),
        true,
      ),
      identity([
        'Client: ניב תמיר (national id on file: yes)',
        'Marital status: married (questionnaire)',
        'Spouse on file: מיכל תמיר (name from a document the client sent); national id: known (from a document the client sent)',
      ]),
    );
  });

  it('spouse with a name only, from the questionnaire; not married; id on file read from the record', () => {
    assert.equal(
      buildClientIdentitySection(TOKEN, client({ id_number: '025699448', marital_status: 'not_married', spouse: { name: 'מיכל תמיר', name_source: 'questionnaire' } }), null),
      identity([
        'Client: ניב תמיר (national id on file: yes)',
        'Marital status: not married (questionnaire)',
        'Spouse on file: מיכל תמיר (name from questionnaire); national id: not known',
      ]),
    );
  });

  it('spouse with an id only, from the CRM card', () => {
    assert.equal(
      buildClientIdentitySection(TOKEN, client({ spouse: { id_number: '123456782', id_source: 'crm' } }), false),
      identity(['Client: ניב תמיר (national id on file: no)', 'Marital status: unknown', 'Spouse on file: name unknown; national id: known (from CRM card)']),
    );
  });

  it('nothing known', () => {
    assert.equal(
      buildClientIdentitySection(TOKEN, client({}), false),
      identity(['Client: ניב תמיר (national id on file: no)', 'Marital status: unknown', 'Spouse on file: none on file']),
    );
  });

  it('a variable written inside a client name reaches the model as written', () => {
    const section = buildClientIdentitySection(TOKEN, client({ marital_status: 'married' }, 'דנה {{marital_status}}'), false);
    assert.equal(
      section,
      identity(['Client: דנה {{marital_status}} (national id on file: no)', 'Marital status: married (questionnaire)', 'Spouse on file: none on file']),
    );
  });
});

describe('INTAKE STATUS: the exact text', () => {
  const intake = (lines: string[]) => block('INTAKE STATUS', lines);

  it('fixed questions still unanswered', () => {
    assert.equal(
      buildIntakeSection(TOKEN, { unresolvedCount: 3, allSettled: false, unansweredQuestions: 2 }),
      intake(['שאלות בירור פתוחות (status: unresolved): 3', 'שאלות קבועות שטרם נענו (מקטע INTAKE QUESTIONS AND ANSWERS): 2 — עדיין אין להשלים את היעד.']),
    );
  });

  it('every document is settled', () => {
    assert.equal(
      buildIntakeSection(TOKEN, { unresolvedCount: 0, allSettled: true }),
      intake([
        'שאלות בירור פתוחות (status: unresolved): 0',
        'מצב הרשימה: כל המסמכים הוסדרו — סיים את הריצה בקריאה ל-goal_complete. אין לשלוח הודעת סיכום ואין לבקש מהלקוח אישור. חריג יחיד: קובץ שהתקבל, אינו תואם לאף פריט ברשימה ועדיין לא בורר עם הלקוח - שאל עליו קודם, בהודעה רגילה.',
      ]),
    );
  });

  it('documents still open; answered questions do not change the line', () => {
    const expected = intake(['שאלות בירור פתוחות (status: unresolved): 4', 'מצב הרשימה: יש מסמכים שטרם הוסדרו — עדיין אין להשלים את היעד.']);
    assert.equal(buildIntakeSection(TOKEN, { unresolvedCount: 4, allSettled: false }), expected);
    assert.equal(buildIntakeSection(TOKEN, { unresolvedCount: 4, allSettled: false, unansweredQuestions: 0 }), expected);
  });

  it('no intake state: no block', () => {
    assert.equal(buildIntakeSection(TOKEN), '');
  });
});

describe('COLLECTION DEADLINE: the exact text', () => {
  const now = new Date('2026-12-11T10:00:00Z');
  const deadline = (line: string) => block('COLLECTION DEADLINE', [line]);

  it('a date in the future', () => {
    assert.equal(buildDeadlineSection(TOKEN, client({ due_date: '2026-12-20' }), now), deadline('All documents should be collected by: 2026-12-20 (9 day(s) from now)'));
  });

  it('today', () => {
    assert.equal(buildDeadlineSection(TOKEN, client({ due_date: '2026-12-11' }), now), deadline('All documents should be collected by: 2026-12-11 (TODAY)'));
  });

  it('a date that passed', () => {
    assert.equal(buildDeadlineSection(TOKEN, client({ due_date: '2026-12-08' }), now), deadline('All documents should be collected by: 2026-12-08 (3 day(s) OVERDUE)'));
  });

  it('no date: no block', () => {
    assert.equal(buildDeadlineSection(TOKEN, client({}), now), '');
  });
});
