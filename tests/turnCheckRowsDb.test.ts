/**
 * The check rows of one planner turn against a real database (openspec
 * `code-gates`, "Checks reported by validate_tool_calls"): the engine's turn
 * runner with hand-written calls instead of the model. Runs only through
 * `npm run test:db` (or with DB_TESTS=1). The client is a paused test client
 * and the run is held, so nothing is sent.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { ToolCall } from '../src/agents/declarationOfCapital/decisionTools.js';

const enabled = process.env['DB_TESTS'] === '1' || process.env['npm_lifecycle_event'] === 'test:db';

describe('the check rows of a planner turn (DB)', { skip: enabled ? false : 'run with `npm run test:db` against the local database' }, () => {
  let pool: typeof import('../src/db/pool.js')['pool'];
  let clients: typeof import('../src/db/queries/clients.js');
  let clientDocuments: typeof import('../src/db/queries/clientDocuments.js');
  let messages: typeof import('../src/db/queries/messages.js');
  let clientFiles: typeof import('../src/db/queries/clientFiles.js');
  let agentInstances: typeof import('../src/db/queries/agentInstances.js');
  let plan: typeof import('../src/agents/declarationOfCapital/plan.js');
  let userId = '';
  let instanceId = '';
  const stamp = Date.now();

  type Row = { action: string; occurred_at: Date; detail: Record<string, unknown> };
  /** The check rows and the tool steps of the client, in the order the database stamped them; waits for `count` rows. */
  const rowsOf = async (clientId: string, count: number): Promise<Row[]> => {
    const read = async () =>
      (await pool.query<Row>(`SELECT action, occurred_at, detail FROM audit_events WHERE client_id = $1 AND (action LIKE 'validate\\_%' OR detail ? 'tool') ORDER BY occurred_at, id`, [clientId])).rows;
    let rows = await read();
    for (let i = 0; i < 40 && rows.length < count; i++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      rows = await read();
    }
    return rows;
  };
  const checksOf = (row: Row) => (row.detail['checks'] as { key: string; passed: boolean | null }[]).map((c) => [c.key, c.passed]);

  before(async () => {
    ({ pool } = await import('../src/db/pool.js'));
    clients = await import('../src/db/queries/clients.js');
    clientDocuments = await import('../src/db/queries/clientDocuments.js');
    messages = await import('../src/db/queries/messages.js');
    clientFiles = await import('../src/db/queries/clientFiles.js');
    agentInstances = await import('../src/db/queries/agentInstances.js');
    plan = await import('../src/agents/declarationOfCapital/plan.js');
    const { rows } = await pool.query<{ id: string }>(`INSERT INTO users (email, name) VALUES ($1, 'turn check rows test') RETURNING id`, [`turn-rows-owner-${stamp}@test.invalid`]);
    userId = rows[0]!.id;
    instanceId = (await agentInstances.enableInstance(userId, 'declaration_of_capital')).id;
    const waSenders = await import('../src/db/queries/waSenders.js');
    await waSenders.upsertForInstance(instanceId, `+1557${String(stamp).slice(-7)}`);
  });

  after(async () => {
    if (userId) await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    const { sendMessageQueue } = await import('../src/queue/sendMessageQueue.js');
    const { redisConnection } = await import('../src/queue/connection.js');
    await sendMessageQueue.close();
    redisConnection.disconnect();
    await pool.end();
    // The event publisher keeps its own Redis connection.
    setImmediate(() => process.exit());
  });

  test('a turn writes validate_tool_calls first, then the step of the call, then validate_message', async () => {
    const said = 'יש לי חשבון בנק בהפועלים';
    const phone = `+9725${String(stamp).slice(-8)}`;
    const { id: clientId } = await clients.insert({ userId, agentInstanceId: instanceId, name: 'ישראל ישראלי', emailAddress: `turn-rows-${stamp}@test.invalid`, phone, agentFields: {}, paused: true, isTest: true });
    await pool.query('UPDATE clients SET wa_phone = $2, wa_enabled = true WHERE id = $1', [clientId, phone]);
    const message = (await messages.insertInboundIfNew(clientId, { channel: 'whatsapp', providerMessageId: `turn-rows-in-${stamp}`, subject: '', body: said, sentAt: new Date(Date.now() - 60_000) }))!;
    const line = await clientDocuments.insert({ clientId, name: 'אישור יתרות בנק ליום 31.12.2025', typeKey: 'bank_balance', status: 'unresolved' });

    const step = await plan.startRunWithoutModel(
      { instance: await agentInstances.getById(instanceId), client: (await clients.getById(clientId))!, accountant: null, hints: { hold: true, trigger: 'client_message' } } as Parameters<typeof plan.startRunWithoutModel>[0],
      async () => assert.fail('no file was received, so nothing is checked'),
      null,
    );

    // Turn 1: the call is in the right form, and a rule of the tool refuses it (a required row needs an instance).
    // The model loop stamps every call with its turn; the test writes the calls itself.
    // The declaration of capital offers its tools under long names (openspec `planner-answer-tools`): the step is stored under the name the model called.
    const refused: ToolCall = { name: 'decide_if_document_type_is_required', turn: 1, args: { document_id: line.id, resolution: 'required', evidence_message_id: message.id, evidence_quote: said, proven_by_file_id: '' } };
    const first = await step([refused]);
    assert.equal(first.ended, false);
    assert.match(first.results[0]!.output, /^refused: decide_if_document_type_is_required \(resolution required\) for document \S+ was NOT applied: .* in the same turn call add_required_document_to_client_list once for each item/);

    // Turn 2: a tool that is not offered — the name this tool had before the long names.
    const second = await step([{ name: 'set_required', turn: 2, args: {} }]);
    assert.equal(second.ended, false);
    assert.match(second.results[0]!.output, /^refused: /);

    const stamped = await rowsOf(clientId, 5);
    // Only the first row of a turn is stored before the others (`recordAuditInOrder`): the step of the call and the
    // `validate_message` row are stored side by side, and the screen places `validate_message` last (timelineRows.ts).
    for (const turn of [1, 2]) {
      const ofTurn = stamped.filter((r) => r.detail['turn'] === turn);
      assert.equal(ofTurn[0]!.action, 'validate_tool_calls', `turn ${turn}: validate_tool_calls is stored first`);
    }
    const place = (r: Row) => (r.action === 'validate_tool_calls' ? 0 : r.action === 'validate_message' ? 2 : 1);
    const rows = [...stamped].sort((a, b) => Number(a.detail['turn']) - Number(b.detail['turn']) || place(a) - place(b));
    assert.deepEqual(rows.map((r) => [r.action, r.detail['turn']]), [
      ['validate_tool_calls', 1],
      ['decide_if_document_type_is_required', 1],
      ['validate_message', 1],
      ['validate_tool_calls', 2],
      // A tool that does not exist has no step of its own.
      ['validate_message', 2],
    ]);
    const [calls1, tool1, turn1, calls2, turn2] = rows as [Row, Row, Row, Row, Row];
    // The check of the calls passed: the refusal is a rule of the tool, on the step of the call and in the list of the turn.
    assert.equal(calls1.detail['result'], true);
    assert.deepEqual(checksOf(calls1), [['tool_calls', true]]);
    assert.equal(tool1.detail['refused'], true);
    assert.equal(tool1.detail['tool'], 'decide_if_document_type_is_required');
    // openspec `conversation-trace`: the step holds the call as the model sent it, the check that refused it, and the text the model got back.
    assert.deepEqual(tool1.detail['args'], refused.args);
    assert.equal(tool1.detail['refusedBy'], 'instances_at_least_one');
    assert.equal(tool1.detail['result'], `refused: ${String(tool1.detail['refusal'])}`);
    assert.equal(turn1.detail['result'], false);
    assert.deepEqual(checksOf(turn1), [['tool_calls', true], ['business_rules', false]]);
    // The unknown tool fails the check of the calls; its row names the tool, and the list of the turn keeps the same check.
    assert.equal(calls2.detail['result'], false);
    assert.deepEqual(checksOf(calls2), [['tool_calls', false]]);
    assert.match(String(calls2.detail['reason']), /tool "set_required" is not offered in this request/);
    assert.deepEqual(checksOf(turn2), [['tool_calls', false]]);
  });

  // openspec `planner-answer-tools`, "A list change is known to the next turn, and an add call names its row".
  test('a row decided in turn 1 is a decided row in turn 2, and every add call is answered with the id of its row', async () => {
    const said = 'יש לי חשבון בנק בהפועלים וגם בלאומי';
    const phone = `+9725${String(stamp + 1).slice(-8)}`;
    const { id: clientId } = await clients.insert({ userId, agentInstanceId: instanceId, name: 'ישראל ישראלי', emailAddress: `turn-rows-two-${stamp}@test.invalid`, phone, agentFields: {}, paused: true, isTest: true });
    await pool.query('UPDATE clients SET wa_phone = $2, wa_enabled = true WHERE id = $1', [clientId, phone]);
    const message = (await messages.insertInboundIfNew(clientId, { channel: 'whatsapp', providerMessageId: `turn-rows-two-in-${stamp}`, subject: '', body: said, sentAt: new Date(Date.now() - 60_000) }))!;
    const line = await clientDocuments.insert({ clientId, name: 'אישור יתרות בנק ליום 31.12.2025', typeKey: 'bank_balance', status: 'unresolved' });
    const step = await plan.startRunWithoutModel(
      { instance: await agentInstances.getById(instanceId), client: (await clients.getById(clientId))!, accountant: null, hints: { hold: true, trigger: 'client_message' } } as Parameters<typeof plan.startRunWithoutModel>[0],
      async () => assert.fail('no file was received, so nothing is checked'),
      null,
    );
    const quote = { evidence_message_id: message.id, evidence_quote: 'חשבון בנק בהפועלים', proven_by_file_id: '' };
    const add = (name: string, turn: number): ToolCall => ({
      name: 'add_required_document_to_client_list',
      turn,
      args: { anchor_document_id: line.id, name, description: '', already_provided: false, file_ids: [], paper_key: '', ...quote },
    });

    // Turn 1: the decision and its item together. No file is named, and the add call still names the row it made.
    const first = await step([{ name: 'decide_if_document_type_is_required', turn: 1, args: { document_id: line.id, resolution: 'required', ...quote } }, add('אישור יתרות — בנק הפועלים', 1)]);
    assert.equal(first.results[0]!.output, `resolved required · 1 rows — document ids ${line.id}`);
    assert.equal(first.results[1]!.output, `created "אישור יתרות — בנק הפועלים" — document id ${line.id}`);

    // Turn 2: a second item under the same row. The row is decided now, so the call is accepted.
    const second = await step([add('אישור יתרות — בנק לאומי', 2)]);
    assert.match(second.results[0]!.output, /^created "אישור יתרות — בנק לאומי" — document id [0-9a-f-]{36}$/);
    const list = await clientDocuments.listForClient(clientId);
    assert.deepEqual(list.map((d) => [d.name, d.status]).sort(), [['אישור יתרות — בנק הפועלים', 'pending'], ['אישור יתרות — בנק לאומי', 'pending']]);

    // Each add call has its own step in the trace.
    const stamped = await rowsOf(clientId, 7);
    assert.deepEqual(stamped.filter((r) => r.action === 'add_required_document_to_client_list').map((r) => r.detail['turn']).sort(), [1, 2]);
  });

  test('an item that a file proves is named by code, and its add call is still answered with its row and the file check', async () => {
    const phone = `+9725${String(stamp + 2).slice(-8)}`;
    const { id: clientId } = await clients.insert({ userId, agentInstanceId: instanceId, name: 'ישראל ישראלי', emailAddress: `turn-rows-file-${stamp}@test.invalid`, phone, agentFields: {}, paused: true, isTest: true });
    await pool.query('UPDATE clients SET wa_phone = $2, wa_enabled = true WHERE id = $1', [clientId, phone]);
    const message = (await messages.insertInboundIfNew(clientId, { channel: 'whatsapp', providerMessageId: `turn-rows-file-in-${stamp}`, subject: '', body: '', sentAt: new Date(Date.now() - 60_000) }))!;
    const line = await clientDocuments.insert({ clientId, name: 'אישור יתרה בקרן השתלמות ליום 31.12.2025', typeKey: 'study_fund', status: 'unresolved' });
    // A report of a known company, read with high confidence, in the client's own name: the file proves its own item.
    const file = (await clientFiles.insertIfNew({ clientId, messageId: message.id, providerAttachmentId: `turn-rows-file-${stamp}`, blobKey: `test/turn-rows-${stamp}`, filename: 'report.pdf', contentType: 'application/pdf', sizeBytes: 1000, sha256: `turn-rows-${stamp}` }))!;
    await clientFiles.setAnalysis(file.id, 'done', {
      document_kind: 'דוח שנתי לקרן השתלמות',
      summary: '',
      tax_year: '2025',
      subject_name: 'ישראלי ישראל',
      issuer_name: 'הפניקס פנסיה וגמל בע"מ',
      holdings: [{ product: 'הפניקס השתלמות', holder_name: 'ישראלי ישראל', account_number: '0817' }],
      holdings_partial: false,
      employer_name: 'אלעד מערכות תוכנה',
      matched_document_id: null,
      legible: true,
      confidence: 'high',
      injection_suspected: false,
      document_type: 'study_fund',
    } as Parameters<typeof clientFiles.setAnalysis>[2]);
    const step = await plan.startRunWithoutModel(
      { instance: await agentInstances.getById(instanceId), client: (await clients.getById(clientId))!, accountant: null, hints: { hold: true, trigger: 'client_message' } } as Parameters<typeof plan.startRunWithoutModel>[0],
      async (client, _instance, targets) => {
        const results = [];
        for (const t of targets) {
          await clientDocuments.markApproved(t.documentId, client.id, { passed: true, attempts: 1, file_id: t.fileId, reasons: [], verified_at: new Date().toISOString() });
          results.push({ documentId: t.documentId, fileId: t.fileId, outcome: 'approved' as const });
        }
        return results;
      },
      null,
    );
    const proof = { evidence_message_id: '', evidence_quote: '', proven_by_file_id: file.id };

    // The model gives the item its own name. Code names the row after the company and the employer of the file.
    const out = await step([
      { name: 'decide_if_document_type_is_required', turn: 1, args: { document_id: line.id, resolution: 'required', ...proof } },
      { name: 'add_required_document_to_client_list', turn: 1, args: { anchor_document_id: line.id, name: 'קרן השתלמות - אישור מס ליום 31.12.2025', description: '', already_provided: false, file_ids: [file.id], paper_key: '', ...proof } },
    ]);
    assert.equal(out.results[0]!.output, `resolved required · 1 rows — document ids ${line.id}`);
    const [row] = await clientDocuments.listForClient(clientId);
    assert.notEqual(row!.name, 'קרן השתלמות - אישור מס ליום 31.12.2025');
    assert.equal(row!.status, 'approved');
    assert.ok(out.results[1]!.output.startsWith(`created "${row!.name}" · 1 file — document id ${line.id} · verification: APPROVED`), out.results[1]!.output);
  });
});
