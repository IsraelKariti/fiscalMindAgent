import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { isIsoDateTime, stepSummaryOf } from '../web/src/components/stepSummary.js';

const BANK = 'אישור יתרות — בנק הפועלים';
const FUND = 'קרן השתלמות — אלטשולר';

test('apply_additions: anchor name and instance names, count consumed, clientName dropped', () => {
  const rows = stepSummaryOf('apply_additions', {
    clientName: 'דני',
    count: 1,
    entries: [{ anchorId: 'd3', anchorName: 'טופס 106', instances: ['טופס 106 — מעסיק א', 'טופס 106 — מעסיק ב'] }],
  });
  assert.deepEqual(rows, [{ key: 'added_instances', items: ['טופס 106: טופס 106 — מעסיק א, טופס 106 — מעסיק ב'] }]);
});

test('apply_retirements: name and quote per row; old id-only rows fall back to the id', () => {
  const rows = stepSummaryOf('apply_retirements', {
    clientName: 'דני',
    count: 1,
    rows: [{ id: 'd1', name: BANK, quote: 'סגרתי את החשבון' }],
  });
  assert.deepEqual(rows, [{ key: 'retired_documents', items: [`${BANK} · "סגרתי את החשבון"`] }]);

  const old = stepSummaryOf('apply_retirements', { clientName: 'דני', count: 2, rows: ['d1', 'd2'] });
  assert.deepEqual(old, [{ key: 'retired_documents', items: ['d1', 'd2'] }]);
});

test('apply_stated_costs: name, amount, currency and quote per row (openspec chat-stated-cost)', () => {
  const rows = stepSummaryOf('apply_stated_costs', {
    clientName: 'דני',
    count: 1,
    rows: [{ id: 'd1', name: BANK, amount: 85000, currency: 'ILS', quote: 'שילמתי 85,000', messageId: 'm1' }],
  });
  assert.deepEqual(rows, [{ key: 'stated_costs', items: [`${BANK}: 85,000 ILS · "שילמתי 85,000"`] }]);
});

test('apply_resolutions: verdict per document, quote for not_required, instances for required', () => {
  const rows = stepSummaryOf('apply_resolutions', {
    clientName: 'דני',
    count: 2,
    rows: [
      { id: 'd1', name: BANK, resolution: 'not_required', quote: 'אין לי' },
      { id: 'd2', name: FUND, resolution: 'required', instances: ['אלטשולר', 'מיטב'] },
    ],
  });
  assert.deepEqual(rows, [{ key: 'resolved_documents', items: [`${BANK} — not_required · "אין לי"`, `${FUND} — required · אלטשולר, מיטב`] }]);
});

test('apply_collections: names preferred over ids, pairs show file and document', () => {
  const rows = stepSummaryOf('apply_collections', {
    clientName: 'דני',
    proposed: ['d1', 'd2'],
    proposedNames: [BANK, FUND],
    collected: ['d1'],
    collectedNames: [BANK],
    claimed: ['d2'],
    claimedNames: [FUND],
    pairs: [{ fileId: 'f1', fileName: 'statement.pdf', documentId: 'd1', documentName: BANK }],
  });
  assert.deepEqual(rows, [
    { key: 'collected', items: [BANK] },
    { key: 'claimed', items: [FUND] },
    { key: 'proposed', items: [BANK, FUND] },
    { key: 'pairs', items: [`statement.pdf → ${BANK}`] },
  ]);
  // Old rows: ids only, empty lists omitted.
  const old = stepSummaryOf('apply_collections', { clientName: 'דני', proposed: ['d1'], collected: ['d1'], claimed: [], pairs: [] });
  assert.deepEqual(old, [
    { key: 'collected', items: ['d1'] },
    { key: 'proposed', items: ['d1'] },
  ]);
});

test('document rows: evidence objects render as quotes, arrays as items, primitives as values', () => {
  assert.deepEqual(
    stepSummaryOf('document.retired', { clientName: 'דני', name: BANK, typeKey: 'bank_balance', evidence: { message_id: 'm1', quote: 'סגרתי' } }),
    [
      { key: 'name', value: BANK },
      { key: 'typeKey', value: 'bank_balance' },
      { key: 'evidence', value: '"סגרתי"' },
    ],
  );
  assert.deepEqual(
    stepSummaryOf('document.resolved', { clientName: 'דני', name: BANK, resolution: 'not_required', evidence: { source: 'form', question: 'יש חשבון?', quote: 'לא' } }),
    [
      { key: 'name', value: BANK },
      { key: 'resolution', value: 'not_required' },
      { key: 'evidence', value: 'יש חשבון?: "לא"' },
    ],
  );
  assert.deepEqual(stepSummaryOf('document.instances_added', { clientName: 'דני', typeKey: 't', instances: ['a', 'b'] }), [
    { key: 'typeKey', value: 't' },
    { key: 'instances', items: ['a', 'b'] },
  ]);
  assert.deepEqual(stepSummaryOf('document.collected', { clientName: 'דני', documentIds: ['d1'], names: [BANK] }), [{ key: 'documents', items: [BANK] }]);
  assert.deepEqual(stepSummaryOf('document.claimed', { clientName: 'דני', documentIds: ['d1'] }), [{ key: 'documents', items: ['d1'] }]);
  assert.deepEqual(stepSummaryOf('document.verification_failed', { clientName: 'דני', name: BANK, fileId: 'f1', attempt: 2, reasons: ['as_of_date'] }), [
    { key: 'name', value: BANK },
    { key: 'fileId', value: 'f1' },
    { key: 'attempt', value: '2' },
    { key: 'reasons', items: ['as_of_date'] },
  ]);
});

test('verify_extraction: typed fields render by label, null as "not found"; checks and result stay with the header', () => {
  const rows = stepSummaryOf('verify_extraction', {
    clientName: 'דני',
    name: BANK,
    fileId: 'f1',
    attempt: 1,
    result: true,
    issuer: 'בנק הפועלים',
    fields: [
      { key: 'account_number', label: 'מספר חשבון', value: '12-345-678' },
      { key: 'current_account_balance', label: 'יתרת עו"ש ליום 31.12', value: 52340.55 },
      { key: 'deposits_balance', label: 'יתרת פיקדונות וחסכונות', value: null },
    ],
    checks: [{ key: 'legible', passed: true, note: null, observed: 'קריא', expected: null }],
    reasons: [],
  });
  assert.deepEqual(rows, [
    { key: 'extracted_fields', items: ['מספר חשבון: 12-345-678', 'יתרת עו"ש ליום 31.12: 52,340.55', 'יתרת פיקדונות וחסכונות: לא נמצא'] },
    { key: 'name', value: BANK },
    { key: 'fileId', value: 'f1' },
    { key: 'attempt', value: '1' },
    { key: 'issuer', value: 'בנק הפועלים' },
  ]);
  // A row without fields (untyped document, or written before the change) has no extracted_fields row.
  assert.deepEqual(stepSummaryOf('verify_extraction', { clientName: 'דני', name: BANK, issuer: null, reasons: [] }), [{ key: 'name', value: BANK }]);
});

test('verify_extraction: the parties the extraction listed render as one line each (name · role · masked id · resolved as)', () => {
  const rows = stepSummaryOf('verify_extraction', {
    clientName: 'ניב',
    name: 'חוזה רכישה — דינוביץ 47',
    fileId: 'f1',
    result: true,
    issuer: null,
    subject_matched: 'client',
    parties: [
      { name: 'מקמל חזי', role: 'counterparty', masked_id: '••••••542', resolved: 'none' },
      { name: 'תמיר ניב', role: 'owner', masked_id: '••••••448', resolved: 'client' },
      { name: 'תמיר מיכל', role: 'owner', masked_id: null, resolved: 'co_owner' },
    ],
    checks: [],
    reasons: [],
  });
  assert.deepEqual(rows, [
    { key: 'parties', items: ['מקמל חזי · הצד השני · ••••••542', 'תמיר ניב · בעלים · ••••••448 · הלקוח', 'תמיר מיכל · בעלים · בעלים נוסף'] },
    { key: 'name', value: 'חוזה רכישה — דינוביץ 47' },
    { key: 'fileId', value: 'f1' },
    { key: 'subject_matched', value: 'client' },
  ]);
});

test('message and review steps: flat keys become labelled values; header keys are skipped', () => {
  assert.deepEqual(
    stepSummaryOf('send_reply', { clientName: 'דני', draftId: 'e1', channel: 'whatsapp', kind: 'freeform', send_at: '2026-09-13T15:04:00', chars: 120 }),
    [
      { key: 'draftId', value: 'e1' },
      { key: 'channel', value: 'whatsapp' },
      { key: 'kind', value: 'freeform' },
      { key: 'send_at', value: '2026-09-13T15:04:00' },
      { key: 'chars', value: '120' },
    ],
  );
  assert.deepEqual(stepSummaryOf('review.message_pending', { clientName: 'דני', channel: 'whatsapp', scheduledFor: '2026-09-13T12:04:00.000Z' }), [
    { key: 'channel', value: 'whatsapp' },
    { key: 'scheduledFor', value: '2026-09-13T12:04:00.000Z' },
  ]);
  assert.deepEqual(stepSummaryOf('validate_message', { clientName: 'דני', result: true, reason: 'ok', checks: [{ key: 'json_schema', passed: true }], attempt: 1 }), [
    { key: 'attempt', value: '1' },
  ]);
});

test('unknown actions and nested values fall back to generic rows; null and empty are omitted', () => {
  assert.deepEqual(stepSummaryOf('admin.something', { clientName: 'x', a: 'b', n: null, empty: [], objs: [{ q: 1 }], nested: { k: 'v' } }), [
    { key: 'a', value: 'b' },
    { key: 'objs', items: ['{"q":1}'] },
    { key: 'nested', value: '{"k":"v"}' },
  ]);
  assert.deepEqual(stepSummaryOf('goal.completed', { clientName: 'x' }), []);
});

test('isIsoDateTime recognizes ISO datetimes only', () => {
  assert.equal(isIsoDateTime('2026-09-13T12:04:00.000Z'), true);
  assert.equal(isIsoDateTime('2026-09-13T15:04:00'), true);
  assert.equal(isIsoDateTime('2026-09-13'), false);
  assert.equal(isIsoDateTime('whatsapp'), false);
});

test('apply_collections: the per-company split renders the rename and the created rows, nothing left over', () => {
  const rows = stepSummaryOf('apply_collections', {
    clientName: 'ניב',
    proposed: ['d1'],
    proposedNames: ['ביטוח מנהלים ניב — הראל'],
    collected: ['d1', 'd-clal'],
    collectedNames: ['ביטוח מנהלים ניב — הראל', 'ביטוח מנהלים ניב — כלל'],
    claimed: [],
    claimedNames: [],
    pairs: [
      { fileId: 'f1', fileName: 'scan-p1-9.pdf', documentId: 'd1', documentName: 'ביטוח מנהלים ניב — הראל' },
      { fileId: 'f-clal', fileName: 'scan-p10-11.pdf', documentId: 'd-clal', documentName: 'ביטוח מנהלים ניב — כלל' },
    ],
    refused: [],
    split: {
      renamed: [{ documentId: 'd1', oldName: 'ביטוח מנהלים ניב', newName: 'ביטוח מנהלים ניב — הראל' }],
      created: [{ documentId: 'd-clal', name: 'ביטוח מנהלים ניב — כלל', fromDocumentId: 'd1', fromName: 'ביטוח מנהלים ניב', fileId: 'f-clal', fileName: 'scan-p10-11.pdf' }],
    },
  });
  assert.deepEqual(rows, [
    { key: 'collected', items: ['ביטוח מנהלים ניב — הראל', 'ביטוח מנהלים ניב — כלל'] },
    { key: 'proposed', items: ['ביטוח מנהלים ניב — הראל'] },
    { key: 'pairs', items: ['scan-p1-9.pdf → ביטוח מנהלים ניב — הראל', 'scan-p10-11.pdf → ביטוח מנהלים ניב — כלל'] },
    { key: 'renamed_by_company', items: ['ביטוח מנהלים ניב → ביטוח מנהלים ניב — הראל'] },
    { key: 'created_by_company', items: ['ביטוח מנהלים ניב — כלל ← scan-p10-11.pdf'] },
  ]);
});

test('apply_collections: an employer row of the split shows its employer after the file; a company row does not', () => {
  const rows = stepSummaryOf('apply_collections', {
    clientName: 'ניב',
    proposed: [],
    proposedNames: [],
    collected: [],
    collectedNames: [],
    claimed: [],
    claimedNames: [],
    pairs: [],
    refused: [],
    split: {
      renamed: [{ documentId: 'd1', oldName: 'קרן השתלמות ניב', newName: 'קרן השתלמות ניב — מיטב — פרייסמנס בע"מ' }],
      created: [
        { documentId: 'd-e2', name: 'קרן השתלמות ניב — מיטב — ראנדקום בע"מ', fromDocumentId: 'd1', fromName: 'קרן השתלמות ניב', fileId: 'f-e2', fileName: 'scan-p34-35.pdf', employer: 'ראנדקום בע"מ' },
        { documentId: 'd-mor', name: 'קרן השתלמות ניב — מור', fromDocumentId: 'd1', fromName: 'קרן השתלמות ניב', fileId: 'f-mor', fileName: 'scan-p20-21.pdf' },
      ],
    },
  });
  assert.deepEqual(rows, [
    { key: 'renamed_by_company', items: ['קרן השתלמות ניב → קרן השתלמות ניב — מיטב — פרייסמנס בע"מ'] },
    { key: 'created_by_company', items: ['קרן השתלמות ניב — מיטב — ראנדקום בע"מ ← scan-p34-35.pdf (ראנדקום בע"מ)', 'קרן השתלמות ניב — מור ← scan-p20-21.pdf'] },
  ]);
});

// openspec `conversation-trace` (adapter-translation-visible): the two
// translation steps list every change, and an empty list reads as a dash
// instead of vanishing, so "nothing filled" is visible.
test('translate_request: provider, stage, every change list (empty ones as a dash), booleans as yes/no', () => {
  const rows = stepSummaryOf('translate_request', {
    clientName: 'x',
    provider: 'anthropic',
    purpose: 'injection_detection_llm',
    model: 'claude-opus-5',
    schema_changed: true,
    null_removed: ['evidence'],
    required_dropped: ['evidence'],
    keywords_stripped: [],
    additional_properties_forced: [],
    omitted: ['temperature'],
    tools_strict: false,
  });
  assert.deepEqual(rows, [
    { key: 'provider', value: 'anthropic' },
    { key: 'purpose', value: 'injection_detection_llm' },
    { key: 'model', value: 'claude-opus-5' },
    { key: 'schema_changed', value: 'כן' },
    { key: 'null_removed', items: ['evidence'] },
    { key: 'required_dropped', items: ['evidence'] },
    { key: 'keywords_stripped', value: '—' },
    { key: 'additional_properties_forced', value: '—' },
    { key: 'omitted', items: ['temperature'] },
    { key: 'tools_strict', value: 'לא' },
  ]);
});

test('restore_answer: the filled paths, or a dash when the adapter filled nothing', () => {
  assert.deepEqual(stepSummaryOf('restore_answer', { provider: 'anthropic', purpose: 'p', model: 'm', filled: ['evidence', 'parties[].id_number'] }), [
    { key: 'provider', value: 'anthropic' },
    { key: 'purpose', value: 'p' },
    { key: 'model', value: 'm' },
    { key: 'filled', items: ['evidence', 'parties[].id_number'] },
  ]);
  assert.deepEqual(stepSummaryOf('restore_answer', { provider: 'anthropic', purpose: 'p', model: 'm', filled: [] }).at(-1), { key: 'filled', value: '—' });
});

test('fallback_model: both models, their providers and the reason (openspec llm-model-settings)', () => {
  assert.deepEqual(
    stepSummaryOf('fallback_model', {
      purpose: 'file_classification',
      from_model: 'gemini-3.7-flash',
      from_provider: 'gemini',
      to_model: 'claude-opus-5',
      to_provider: 'anthropic',
      failure_reason: 'status 503',
      failure_error: 'overloaded',
    }),
    [
      { key: 'purpose', value: 'file_classification' },
      { key: 'from_model', value: 'gemini-3.7-flash' },
      { key: 'from_provider', value: 'gemini' },
      { key: 'to_model', value: 'claude-opus-5' },
      { key: 'to_provider', value: 'anthropic' },
      { key: 'failure_reason', value: 'status 503' },
      { key: 'failure_error', value: 'overloaded' },
    ],
  );
});

// openspec `conversation-trace` (accountant-email-in-trace): an accountant
// email renders as kind, recipient, subject and body; old rows have no body.
test('email.accountant_sent: kind in Hebrew, to, subject, body; clientName and resendId handled', () => {
  const rows = stepSummaryOf('email.accountant_sent', {
    clientName: 'דני',
    kind: 'goal_complete',
    to: 'acc@example.com',
    subject: 'כל המסמכים של דני התקבלו',
    body: 'שלום,\n\nהכל התקבל.',
    resendId: 're_123',
  });
  assert.deepEqual(rows, [
    { key: 'kind', value: 'כל המסמכים התקבלו' },
    { key: 'to', value: 'acc@example.com' },
    { key: 'subject', value: 'כל המסמכים של דני התקבלו' },
    { key: 'body', value: 'שלום,\n\nהכל התקבל.' },
    { key: 'resendId', value: 're_123' },
  ]);
});

test('email.accountant_sent: an old row without kind or body still shows to and subject', () => {
  const rows = stepSummaryOf('email.accountant_sent', { clientName: 'דני', to: 'acc@example.com', subject: 'נושא' });
  assert.deepEqual(rows, [
    { key: 'to', value: 'acc@example.com' },
    { key: 'subject', value: 'נושא' },
  ]);
});

test('email.accountant_failed: the error follows the content', () => {
  const rows = stepSummaryOf('email.accountant_failed', {
    clientName: 'דני',
    kind: 'overdue',
    to: 'acc@example.com',
    subject: 'נושא',
    body: 'גוף',
    error: 'Resend send failed: validation_error',
  });
  assert.deepEqual(rows, [
    { key: 'kind', value: 'תאריך היעד עבר' },
    { key: 'to', value: 'acc@example.com' },
    { key: 'subject', value: 'נושא' },
    { key: 'body', value: 'גוף' },
    { key: 'error', value: 'Resend send failed: validation_error' },
  ]);
});

test('tool-call steps (openspec conversation-trace): the tool key is dropped, booleans read yes/no, the rest renders as recorded', () => {
  assert.deepEqual(
    stepSummaryOf('tie_file', {
      clientName: 'דני',
      tool: 'tie_file',
      turn: 2,
      fileId: 'f1',
      fileName: 'harel.pdf',
      documentId: 'd3',
      name: 'ביטוח מנהלים ניב',
      outcome: 'tied',
      renamedFrom: 'ביטוח מנהלים ניב',
      renamedTo: 'ביטוח מנהלים ניב — הראל',
      created: ['ביטוח מנהלים ניב — כלל ← clal.pdf'],
      reason: 'tied · renamed → ביטוח מנהלים ניב — הראל',
    }),
    [
      { key: 'turn', value: '2' },
      { key: 'fileId', value: 'f1' },
      { key: 'fileName', value: 'harel.pdf' },
      { key: 'documentId', value: 'd3' },
      { key: 'name', value: 'ביטוח מנהלים ניב' },
      { key: 'outcome', value: 'tied' },
      { key: 'renamedFrom', value: 'ביטוח מנהלים ניב' },
      { key: 'renamedTo', value: 'ביטוח מנהלים ניב — הראל' },
      { key: 'created', items: ['ביטוח מנהלים ניב — כלל ← clal.pdf'] },
    ],
  );
  assert.deepEqual(stepSummaryOf('send_whatsapp_text', { clientName: 'דני', tool: 'send_whatsapp_text', draftId: 'e1', rolled: true, chars: 12, reason: 'scheduled' }), [
    { key: 'rolled', value: 'כן' },
    { key: 'draftId', value: 'e1' },
    { key: 'chars', value: '12' },
  ]);
  assert.deepEqual(stepSummaryOf('set_required', { clientName: 'דני', tool: 'set_required', applied: false, documentId: 'd1', reason: 'no change' }), [
    { key: 'applied', value: 'לא' },
    { key: 'documentId', value: 'd1' },
  ]);
});

test('document_fetch.product_read: one line per account, read or kept (openspec harel-provident-fund-kind)', () => {
  const rows = stepSummaryOf('document_fetch.product_read', {
    clientName: 'דני',
    provider: 'harel',
    accounts: [
      { accountNumber: '167211295', files: ['a.pdf', 'b.pdf'], decidedBy: 'a.pdf', documentType: 'pension_provident', kind: 'pension_annual', read: true },
      { accountNumber: '222', files: ['c.pdf'], decidedBy: null, documentType: 'other', kind: 'study_fund_annual', read: false },
      { accountNumber: null, files: ['d.pdf'], decidedBy: 'd.pdf', documentType: 'study_fund', kind: 'study_fund_annual', read: true },
    ],
  });
  assert.deepEqual(rows, [
    {
      key: 'product_read_accounts',
      items: [
        'חשבון 167211295 — קופת גמל / פנסיה · נקבע לפי הקובץ a.pdf',
        'חשבון 222 — נשאר קרן השתלמות: לא ניתן היה לקרוא את המוצר מהקבצים',
        'הקובץ d.pdf — קרן השתלמות · נקבע לפי הקובץ d.pdf',
      ],
    },
    { key: 'provider', value: 'harel' },
  ]);
});

test('document_fetch.product_read: how each account was decided and the item it named (openspec phoenix-provident-fund-kind)', () => {
  // Harel: accounts with several files. One decided in code from the title of
  // its tax certificate, one by a model call, one kept as before.
  const harel = stepSummaryOf('document_fetch.product_read', {
    clientName: 'דני',
    provider: 'harel',
    accounts: [
      {
        accountNumber: '167211295',
        files: ['short.pdf', 'certificate.pdf'],
        decidedBy: 'certificate.pdf',
        documentType: null,
        kind: 'pension_annual',
        read: true,
        decidedFrom: 'file_text',
        title: 'קופת גמל',
        item: 'הראל קופת גמל (…1295)',
      },
      { accountNumber: '333', files: ['x.pdf', 'y.pdf'], decidedBy: 'y.pdf', documentType: 'study_fund', kind: 'study_fund_annual', read: true, decidedFrom: 'model', title: null, item: null },
      { accountNumber: '444', files: ['z.pdf'], decidedBy: null, documentType: null, kind: 'study_fund_annual', read: false, decidedFrom: null, title: null, item: null },
    ],
  });
  assert.deepEqual(harel[0], {
    key: 'product_read_accounts',
    items: [
      'חשבון 167211295 — קופת גמל / פנסיה · נקבע בקוד, לפי הכותרת "אישור מס עבור קופת גמל" בקובץ certificate.pdf · פריט ברשימה: הראל קופת גמל (…1295)',
      'חשבון 333 — קרן השתלמות · נקבע בקריאת מודל (file_classification) של הקובץ y.pdf',
      'חשבון 444 — נשאר קרן השתלמות: לא ניתן היה לקרוא את המוצר מהקבצים',
    ],
  });

  // Phoenix: no account numbers, and two files of one download carry the same
  // name — the product and the item tell the two lines apart.
  const name = 'דוח שנתי מקוצר ואישור מס  2025.pdf';
  const phoenix = stepSummaryOf('document_fetch.product_read', {
    clientName: 'דני',
    provider: 'phoenix',
    accounts: [
      { accountNumber: null, files: [name], decidedBy: name, documentType: null, kind: 'study_fund_annual', read: true, decidedFrom: 'file_text', title: 'קרן השתלמות', item: 'קרן השתלמות בהפניקס' },
      { accountNumber: null, files: [name], decidedBy: name, documentType: 'pension_provident', kind: 'pension_annual', read: true, decidedFrom: 'model', title: null, item: 'קופת גמל להשקעה בהפניקס' },
      { accountNumber: null, files: [name], decidedBy: null, documentType: null, kind: 'study_fund_annual', read: false, decidedFrom: null, title: null, item: null },
    ],
  });
  assert.deepEqual(phoenix[0], {
    key: 'product_read_accounts',
    items: [
      `הקובץ ${name} — קרן השתלמות · נקבע בקוד, לפי הכותרת "אישור מס עבור קרן השתלמות" · פריט ברשימה: קרן השתלמות בהפניקס`,
      `הקובץ ${name} — קופת גמל / פנסיה · נקבע בקריאת מודל (file_classification) · פריט ברשימה: קופת גמל להשקעה בהפניקס`,
      `הקובץ ${name} — נשאר קרן השתלמות: לא ניתן היה לקרוא את המוצר מהקבצים`,
    ],
  });
});

test('document_fetch.file_split: the product of each page, the parts with their pages and items (openspec altshuler-fetch)', () => {
  const rows = stepSummaryOf('document_fetch.file_split', {
    clientName: 'דני',
    provider: 'altshuler_shaham',
    filename: 'דוח שנתי מקוצר ואישורי מס.pdf',
    pageCount: 4,
    cut: true,
    notCutBecause: null,
    pages: [
      { page: 1, product: 'study_fund', titleKind: 'annual_report', title: 'קרן השתלמות' },
      { page: 2, product: 'study_fund', titleKind: null, title: null },
      { page: 3, product: 'provident_fund', titleKind: 'annual_report', title: 'קופת הגמל' },
      { page: 4, product: 'study_fund', titleKind: 'tax_certificate', title: 'קרן השתלמות' },
    ],
    parts: [
      { product: 'study_fund', pages: [1, 2, 4], item: FUND, created: false },
      { product: 'provident_fund', pages: [3], item: 'אישור יתרת קופת גמל ליום 31.12.2025 — אלטשולר שחם', created: true },
    ],
    modelRead: null,
  });
  assert.deepEqual(rows, [
    { key: 'file_split_file', value: 'דוח שנתי מקוצר ואישורי מס.pdf · 4 עמודים' },
    { key: 'file_split_result', value: 'נחתך ל-2 קבצים, אחד לכל מוצר' },
    {
      key: 'file_split_pages',
      items: [
        'עמוד 1 — קרן השתלמות · כותרת דוח שנתי "קרן השתלמות"',
        'עמוד 2 — קרן השתלמות · בלי כותרת — שייך לעמוד שלפניו',
        'עמוד 3 — קופת גמל · כותרת דוח שנתי "קופת הגמל"',
        'עמוד 4 — קרן השתלמות · כותרת אישור מס "קרן השתלמות"',
      ],
    },
    {
      key: 'file_split_parts',
      items: [
        `קרן השתלמות · עמודים 1–2, 4 · פריט ברשימה: ${FUND}`,
        'קופת גמל · עמודים 3 · פריט ברשימה: אישור יתרת קופת גמל ליום 31.12.2025 — אלטשולר שחם (נוצר במסירה הזו)',
      ],
    },
    // The site, as every fetch step shows it.
    { key: 'provider', value: 'altshuler_shaham' },
  ]);
});

test('document_fetch.file_split: a file that was not cut says why, and shows the model read', () => {
  const whole = stepSummaryOf('document_fetch.file_split', {
    filename: 'report.pdf',
    pageCount: 3,
    cut: false,
    notCutBecause: 'one_product',
    pages: [],
    parts: [{ product: 'pension_fund', pages: null, item: null, created: false }],
    modelRead: null,
  });
  assert.deepEqual(whole, [
    { key: 'file_split_file', value: 'report.pdf · 3 עמודים' },
    { key: 'file_split_result', value: 'לא נחתך — הקובץ מחזיק מוצר אחד' },
    { key: 'file_split_parts', items: ['קרן פנסיה · הקובץ כולו · לא שויך לפריט ברשימה'] },
  ]);

  const untitled = stepSummaryOf('document_fetch.file_split', {
    filename: 'scan.pdf',
    pageCount: null,
    cut: false,
    notCutBecause: 'no_title',
    pages: [],
    parts: [{ product: null, pages: null, item: BANK, created: false }],
    modelRead: { documentType: 'pension_provident', item: BANK },
  });
  assert.deepEqual(untitled, [
    { key: 'file_split_file', value: 'scan.pdf' },
    { key: 'file_split_result', value: 'לא נחתך — הקוד לא מצא בקובץ כותרת של קופה; הקובץ נקרא בקריאת מודל (file_classification)' },
    { key: 'file_split_parts', items: [`מוצר לא נקבע · הקובץ כולו · פריט ברשימה: ${BANK}`] },
    { key: 'file_split_model_read', value: `סוג המסמך שהמודל זיהה: pension_provident · הפריט שהמודל ציין: ${BANK}` },
  ]);
});

test('document_fetch.files_filtered: the counts, and one line per downloaded file with its place and reason (openspec pension-all-year-files)', () => {
  const rows = stepSummaryOf('document_fetch.files_filtered', {
    clientName: 'דני',
    provider: 'altshuler_shaham',
    kept: 1,
    dropped: 3,
    files: [
      { name: 'דוח שנתי מקוצר ואישורי מס', place: 'פנסיה', kept: true, reason: 'words_found' },
      { name: 'פירוט הפקדות', place: 'פנסיה', kept: false, reason: 'words_not_found' },
      { name: 'scan.pdf', place: null, kept: false, reason: 'no_text' },
      { name: 'דוח שנתי מקוצר ואישורי מס', place: 'גמל', kept: false, reason: 'copy' },
    ],
  });
  assert.deepEqual(rows, [
    { key: 'files_filtered_result', value: 'נשמרו 1 · נזרקו 3' },
    {
      key: 'files_filtered_files',
      items: [
        'דוח שנתי מקוצר ואישורי מס (באתר: פנסיה) — נשמר — נמצאו בו המילים "אישור מס להצהרת הון"',
        'פירוט הפקדות (באתר: פנסיה) — נזרק — המילים "אישור מס להצהרת הון" לא נמצאו בו',
        'scan.pdf — נזרק — אין בו טקסט שאפשר לקרוא',
        'דוח שנתי מקוצר ואישורי מס (באתר: גמל) — נזרק — עותק של קובץ אחר בהורדה הזו',
      ],
    },
    { key: 'provider', value: 'altshuler_shaham' },
  ]);
});

test('document_fetch.product_read: a file of an unmapped place — its place, the words that decided, the created item, and a file left out', () => {
  const rows = stepSummaryOf('document_fetch.product_read', {
    clientName: 'דני',
    provider: 'harel',
    accounts: [
      {
        accountNumber: '7741203',
        files: ['managers.pdf'],
        place: 'פוליסות חיים',
        decidedBy: 'managers.pdf',
        documentType: null,
        kind: 'life_insurance_annual',
        fromKind: 'other',
        product: 'managers_insurance',
        read: true,
        decidedFrom: 'file_text',
        title: 'שם חברת הביטוח',
        item: 'ביטוח מנהלים — הראל',
        created: true,
        leftOut: null,
      },
      {
        accountNumber: null,
        files: ['risk.pdf'],
        place: 'פוליסות חיים',
        decidedBy: 'risk.pdf',
        documentType: null,
        kind: 'other',
        fromKind: 'other',
        product: 'life_insurance_no_savings',
        read: true,
        decidedFrom: 'file_text',
        title: 'ללא מרכיב חיסכון',
        item: null,
        created: false,
        leftOut: 'no_savings',
      },
      { accountNumber: null, files: ['car.pdf'], place: 'ביטוח כללי', decidedBy: null, documentType: 'bank_balances', kind: 'other', fromKind: 'other', product: null, read: false, decidedFrom: 'model', title: null, item: null, created: false, leftOut: 'not_a_list_document' },
      { accountNumber: null, files: ['scan.pdf'], place: 'פוליסות חיים', decidedBy: null, documentType: null, kind: 'other', fromKind: 'other', product: null, read: false, decidedFrom: null, title: null, item: null, created: false, leftOut: 'could_not_be_read' },
    ],
  });
  assert.deepEqual(rows[0], {
    key: 'product_read_accounts',
    items: [
      'חשבון 7741203 (באתר: פוליסות חיים) — ביטוח מנהלים / פוליסת חיסכון · נקבע בקוד, לפי המילים "שם חברת הביטוח" בקובץ managers.pdf · פריט ברשימה: ביטוח מנהלים — הראל (נוצר במסירה הזו)',
      'הקובץ risk.pdf (באתר: פוליסות חיים) — ביטוח חיים ללא מרכיב חיסכון · נקבע בקוד, לפי המילים "ללא מרכיב חיסכון" · לא נמסר — ביטוח חיים ללא מרכיב חיסכון אינו מסמך של הרשימה',
      'הקובץ car.pdf (באתר: ביטוח כללי) — מוצר לא ידוע · נקבע בקריאת מודל (file_classification) · לא נמסר — התוכן נקרא, ואינו מסמך של הרשימה',
      'הקובץ scan.pdf (באתר: פוליסות חיים) — לא נמסר — לא ניתן היה לקרוא את הקובץ, לא בקוד ולא בקריאת מודל',
    ],
  });
});

test('document_fetch.files_filtered: the lists the site showed follow the files, one line per list (openspec document-fetch)', () => {
  const rows = stepSummaryOf('document_fetch.files_filtered', {
    clientName: 'דני',
    provider: 'migdal',
    kept: 1,
    dropped: 0,
    files: [{ name: 'דוח שנתי מקוצר', place: 'דוח שנתי מקוצר / פנסיה', kept: true, reason: 'words_found' }],
    siteLists: ['מוצר (דוח שנתי מקוצר): כל המוצרים · פנסיה · בריאות · השתלמות', 'שנה: כל השנים · 2025'],
  });
  assert.deepEqual(rows.at(-1), {
    key: 'siteLists',
    items: ['מוצר (דוח שנתי מקוצר): כל המוצרים · פנסיה · בריאות · השתלמות', 'שנה: כל השנים · 2025'],
  });
});

// classify_fetched_file (openspec `document-fetch`): what code read in one
// downloaded file and what it decided. The marks are the step's `checks`,
// which the modal draws; the summary shows the rest.
test('classify_fetched_file: a file decided by its own marks and attached to an item', () => {
  const rows = stepSummaryOf('classify_fetched_file', {
    clientName: 'דני',
    provider: 'menora_mivtachim',
    filename: 'report.pdf',
    place: 'גמל והשתלמות',
    rowName: 'דוח שנתי מקוצר 2025',
    result: true,
    reason: 'decided provident_fund by the words "קופת הגמל"',
    pageCount: 4,
    pages: [],
    product: 'provident_fund',
    kind: 'pension_annual',
    documentType: 'pension_provident',
    decidedFrom: 'own_marks',
    decidedBy: null,
    outcome: 'classified',
    leftOut: null,
    notRecognised: null,
    cut: false,
    parts: [],
    item: 'קופת גמל — מנורה מבטחים',
    created: false,
    checks: [{ key: 'annual_report_title', passed: true, observed: 'קופת הגמל', expected: 'דוח שנתי לעמית ב', note: 'provident_fund' }],
  });
  assert.deepEqual(rows, [
    { key: 'fetched_class_file', value: 'report.pdf · 4 עמודים' },
    { key: 'fetched_class_place', value: 'גמל והשתלמות · דוח שנתי מקוצר 2025' },
    { key: 'fetched_class_result', value: 'קופת גמל' },
    { key: 'fetched_class_how', value: 'בקוד, לפי הסימנים שנמצאו בקובץ (מפורטים בבדיקות)' },
    { key: 'fetched_class_item', value: 'קופת גמל — מנורה מבטחים' },
    { key: 'provider', value: 'menora_mivtachim' },
  ]);
});

test('classify_fetched_file: a file that was not recognised, a file left out, and a file decided by its account', () => {
  const base = { provider: 'harel', filename: 'a.pdf', place: null, rowName: null, pageCount: null, pages: [], parts: [], cut: false, item: null, created: false, kind: null, documentType: null, decidedBy: null, leftOut: null, notRecognised: null };
  const unknown = stepSummaryOf('classify_fetched_file', { ...base, result: false, product: null, decidedFrom: null, outcome: 'not_recognised', notRecognised: 'no_mark' });
  assert.deepEqual(unknown, [
    { key: 'fetched_class_file', value: 'a.pdf' },
    { key: 'fetched_class_result', value: 'לא זוהה — אין בקובץ אף סימן מהכללים של האתר הזה · הקובץ נשמר ואינו משויך לאף פריט' },
    { key: 'provider', value: 'harel' },
  ]);

  const leftOut = stepSummaryOf('classify_fetched_file', { ...base, result: true, product: 'life_insurance_no_savings', decidedFrom: 'own_marks', outcome: 'left_out', leftOut: 'no_savings' });
  assert.deepEqual(leftOut.slice(1, 3), [
    { key: 'fetched_class_result', value: 'ביטוח חיים ללא מרכיב חיסכון · לא נמסר — ביטוח חיים ללא מרכיב חיסכון אינו מסמך של הרשימה' },
    { key: 'fetched_class_how', value: 'בקוד, לפי הסימנים שנמצאו בקובץ (מפורטים בבדיקות)' },
  ]);

  const byAccount = stepSummaryOf('classify_fetched_file', { ...base, result: true, product: 'provident_fund', decidedFrom: 'account', decidedBy: 'certificate.pdf', outcome: 'classified', created: true, item: BANK });
  assert.deepEqual(byAccount.slice(1, 4), [
    { key: 'fetched_class_result', value: 'קופת גמל' },
    { key: 'fetched_class_how', value: 'בקוד, לפי קובץ אחר של אותו חשבון: certificate.pdf' },
    { key: 'fetched_class_item', value: `${BANK} (נוצר במסירה הזו)` },
  ]);
});

test('classify_fetched_file: a cut file lists its pages and the files cut from it, and a cut file names its original', () => {
  const original = stepSummaryOf('classify_fetched_file', {
    provider: 'altshuler_shaham',
    filename: 'gemel.pdf',
    place: 'גמל',
    rowName: null,
    result: true,
    pageCount: 3,
    pages: [
      { page: 1, product: 'study_fund', titleKind: 'annual_report', title: 'קרן השתלמות' },
      { page: 2, product: 'investment_provident_fund', titleKind: 'tax_certificate', title: 'קופת גמל להשקעה' },
      { page: 3, product: 'investment_provident_fund', titleKind: null, title: null },
    ],
    product: null,
    decidedFrom: 'own_marks',
    outcome: 'cut',
    cut: true,
    parts: [
      { product: 'study_fund', pages: [1], filename: 'gemel-p1.pdf', item: BANK, created: false },
      { product: 'investment_provident_fund', pages: [2, 3], filename: 'gemel-p2-3.pdf', item: null, created: false },
    ],
    item: null,
    created: false,
  });
  assert.deepEqual(original, [
    { key: 'fetched_class_file', value: 'gemel.pdf · 3 עמודים' },
    { key: 'fetched_class_place', value: 'גמל' },
    { key: 'fetched_class_result', value: 'נחתך ל-2 קבצים, אחד לכל מוצר' },
    { key: 'fetched_class_how', value: 'בקוד, לפי הכותרת של כל עמוד בקובץ' },
    {
      key: 'fetched_class_pages',
      items: [
        'עמוד 1 — קרן השתלמות · כותרת דוח שנתי "קרן השתלמות"',
        'עמוד 2 — קופת גמל להשקעה · כותרת אישור מס "קופת גמל להשקעה"',
        'עמוד 3 — קופת גמל להשקעה · בלי כותרת — שייך לעמוד שלפניו',
      ],
    },
    {
      key: 'fetched_class_parts',
      items: [`קרן השתלמות · עמודים 1 · פריט ברשימה: ${BANK}`, 'קופת גמל להשקעה · עמודים 2–3 · לא שויך לפריט ברשימה'],
    },
    { key: 'provider', value: 'altshuler_shaham' },
  ]);

  const child = stepSummaryOf('classify_fetched_file', {
    provider: 'altshuler_shaham',
    filename: 'gemel-p2-3.pdf',
    place: 'גמל',
    result: true,
    pageCount: 2,
    pages: [],
    product: 'investment_provident_fund',
    decidedFrom: 'cut',
    outcome: 'classified',
    cut: false,
    parts: [],
    item: BANK,
    created: true,
    cutFrom: { filename: 'gemel.pdf', pages: [2, 3] },
  });
  assert.deepEqual(child.slice(2, 5), [
    { key: 'fetched_class_result', value: 'קופת גמל להשקעה' },
    { key: 'fetched_class_how', value: 'נחתך מהקובץ gemel.pdf · עמודים 2–3 · לפי כותרות העמודים' },
    { key: 'fetched_class_item', value: `${BANK} (נוצר במסירה הזו)` },
  ]);
});

test('validate_page_orientation: the file, and the pages the model listed, one line per direction (openspec upright-scanned-pages)', () => {
  const rows = stepSummaryOf('validate_page_orientation', {
    clientName: 'דני',
    filename: 'contract.pdf',
    result: true,
    reason: null,
    pageCount: 5,
    turnedPageCount: 4,
    turnedPages: [
      { page: 1, side: 'left' },
      { page: 2, side: 'left' },
      { page: 4, side: 'bottom' },
      { page: 3, side: 'left' },
    ],
    checks: [],
  });
  assert.deepEqual(rows, [
    { key: 'page_orientation_file', value: 'contract.pdf · 5 עמודים' },
    { key: 'page_orientation_pages', items: ['עמודים 1–3 — ראש הטקסט בצד שמאל של העמוד', 'עמוד 4 — העמוד הפוך'] },
  ]);

  const upright = stepSummaryOf('validate_page_orientation', { clientName: 'דני', filename: 'scan.pdf', result: true, reason: null, pageCount: 2, turnedPageCount: 0, turnedPages: [], checks: [] });
  assert.deepEqual(upright, [
    { key: 'page_orientation_file', value: 'scan.pdf · 2 עמודים' },
    { key: 'page_orientation_pages', value: 'אין — כל העמודים ישרים' },
  ]);
});

test('file.pages_turned: which pages were turned and which way, or that they were not turned and why (openspec upright-scanned-pages)', () => {
  const turned = stepSummaryOf('file.pages_turned', {
    clientName: 'דני',
    fileId: 'f1',
    filename: 'contract.pdf',
    result: true,
    reason: null,
    pageCount: 5,
    turnedPageCount: 5,
    pages: [1, 2, 3, 4, 5].map((page) => ({ page, degrees: 90 })),
  });
  assert.deepEqual(turned, [
    { key: 'pages_turned_file', value: 'contract.pdf · 5 עמודים' },
    { key: 'pages_turned_result', value: '5 עמודים סובבו; הקובץ כפי שהתקבל נשמר' },
    { key: 'pages_turned_pages', items: ['עמודים 1–5 — רבע סיבוב עם כיוון השעון'] },
  ]);

  const mixed = stepSummaryOf('file.pages_turned', {
    fileId: 'f1',
    filename: 'scan.pdf',
    result: true,
    reason: null,
    pageCount: 4,
    turnedPageCount: 1,
    pages: [{ page: 3, degrees: 180 }],
  });
  assert.deepEqual(mixed, [
    { key: 'pages_turned_file', value: 'scan.pdf · 4 עמודים' },
    { key: 'pages_turned_result', value: 'עמוד אחד סובב; הקובץ כפי שהתקבל נשמר' },
    { key: 'pages_turned_pages', items: ['עמוד 3 — חצי סיבוב'] },
  ]);

  const failed = stepSummaryOf('file.pages_turned', {
    fileId: 'f1',
    filename: 'scan.pdf',
    result: false,
    reason: 'store_failed',
    pageCount: 2,
    turnedPageCount: 2,
    pages: [
      { page: 1, degrees: 270 },
      { page: 2, degrees: 270 },
    ],
  });
  assert.deepEqual(failed, [
    { key: 'pages_turned_file', value: 'scan.pdf · 2 עמודים' },
    { key: 'pages_turned_result', value: 'העמודים לא סובבו — שמירת העותק הישר נכשלה; הקובץ נשאר כפי שהתקבל' },
    { key: 'pages_turned_pages', items: ['עמודים 1–2 — רבע סיבוב נגד כיוון השעון'] },
  ]);
  assert.equal(
    (stepSummaryOf('file.pages_turned', { filename: 'scan.pdf', result: false, reason: 'cannot_turn', pageCount: 2, turnedPageCount: 2, pages: [] })[1] as { value: string }).value,
    'העמודים לא סובבו — הקוד לא הצליח לסובב את העמודים בקובץ; הקובץ נשאר כפי שהתקבל',
  );
});
