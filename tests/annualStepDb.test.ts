/**
 * One step of the annual report planner against a real database (openspec
 * `annual-report-planner-tools`): the live step runner and the live writes,
 * with hand-written calls instead of the model and a fixed verdict instead of
 * the file check. Runs only through `npm run test:db` (or with DB_TESTS=1).
 * Every client is a paused test client and every run is held: a message is
 * stored with its planned time and never queued, so nothing is sent.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { add, attach, say } from './annualRunHelper.js';
import type { FileAnalysis } from '../src/db/types.js';
import type { ToolCall } from '../src/agents/declarationOfCapital/decisionTools.js';

const enabled = process.env['DB_TESTS'] === '1' || process.env['npm_lifecycle_event'] === 'test:db';

describe('a step of the annual report planner (DB)', { skip: enabled ? false : 'run with `npm run test:db` against the local database' }, () => {
  let pool: typeof import('../src/db/pool.js')['pool'];
  let clients: typeof import('../src/db/queries/clients.js');
  let clientDocuments: typeof import('../src/db/queries/clientDocuments.js');
  let clientFiles: typeof import('../src/db/queries/clientFiles.js');
  let messages: typeof import('../src/db/queries/messages.js');
  let scheduledJobs: typeof import('../src/db/queries/scheduledJobs.js');
  let agentInstances: typeof import('../src/db/queries/agentInstances.js');
  let auditEvents: typeof import('../src/db/queries/auditEvents.js');
  let plan: typeof import('../src/agents/declarationOfCapital/plan.js');
  let userId = '';
  let instanceId = '';
  const stamp = Date.now();
  let made = 0;

  type Verify = Parameters<typeof plan.startRunWithoutModel>[1];
  /** The verdict per document, written the way the file check writes it; `batches` holds the documents of each check run. */
  const fixedCheck = (batches: string[][], rejected: ReadonlySet<string> = new Set()): Verify => async (client, _instance, targets) => {
    batches.push(targets.map((t) => t.documentId));
    const results = [];
    for (const t of targets) {
      const bad = rejected.has(t.fileId);
      const record = { passed: !bad, attempts: 1, file_id: t.fileId, reasons: bad ? ['המסמך מתייחס לשנת 2023'] : [], verified_at: new Date().toISOString() };
      await (bad ? clientDocuments.revertToPending : clientDocuments.markApproved)(t.documentId, client.id, record);
      results.push({ documentId: t.documentId, fileId: t.fileId, outcome: bad ? ('reopened' as const) : ('approved' as const) });
    }
    return results;
  };

  /** A paused test client that wrote `text` a moment ago (the 24-hour window is open), with the given list lines. */
  const newClient = async (text: string, lines: { name: string; type: string; status: 'unresolved' | 'pending' }[]) => {
    made += 1;
    const phone = `+9725${String(stamp + made).slice(-8)}`;
    const { id } = await clients.insert({ userId, agentInstanceId: instanceId, name: 'ישראל ישראלי', emailAddress: `step-${made}-${stamp}@test.invalid`, phone, agentFields: { tax_year: 2025 }, paused: true, isTest: true });
    // The document stage: the client approved the questionnaire's summary.
    await pool.query('UPDATE clients SET wa_phone = $2, wa_enabled = true, questionnaire_approved_at = now() WHERE id = $1', [id, phone]);
    const message = (await messages.insertInboundIfNew(id, { channel: 'whatsapp', providerMessageId: `step-in-${made}-${stamp}`, subject: '', body: text, sentAt: new Date(Date.now() - 60_000) }))!;
    const documents = [];
    for (const l of lines) documents.push(await clientDocuments.insert({ clientId: id, name: l.name, typeKey: l.type, status: l.status }));
    return { id, messageId: message.id, documents };
  };
  const newFile = async (clientId: string, messageId: string, analysis: Partial<FileAnalysis>): Promise<string> => {
    made += 1;
    const file = (await clientFiles.insertIfNew({ clientId, messageId, providerAttachmentId: `step-file-${made}-${stamp}`, blobKey: `test/step-${made}`, filename: `file-${made}.pdf`, contentType: 'application/pdf', sizeBytes: 1000, sha256: String(made) }))!;
    await clientFiles.setAnalysis(file.id, 'done', {
      document_kind: 'אישור שנתי',
      summary: '',
      tax_year: '2025',
      subject_name: 'ישראל ישראלי',
      issuer_name: null,
      matched_document_id: null,
      legible: true,
      confidence: 'high',
      injection_suspected: false,
      ...analysis,
    });
    return file.id;
  };
  const startRun = async (clientId: string, verify: Verify): Promise<(...calls: ToolCall[]) => Promise<{ results: string[]; ended: boolean }>> => {
    const step = await plan.startRunWithoutModel(
      { instance: await agentInstances.getById(instanceId), client: (await clients.getById(clientId))!, accountant: null, hints: { hold: true, trigger: 'client_message' } } as Parameters<typeof plan.startRunWithoutModel>[0],
      verify,
    );
    return async (...calls) => {
      const out = await step(calls);
      return { results: out.results.map((r) => r.output), ended: out.ended };
    };
  };
  const listOf = async (clientId: string) => (await clientDocuments.listForClient(clientId)).map((d) => `${d.name} · ${d.status}`).sort();
  const drafts = async (clientId: string) => (await messages.listFullThreadForClient(clientId)).filter((m) => m.direction === 'outbound');
  const noCheck: Verify = async () => assert.fail('no file was received, so nothing is checked');

  before(async () => {
    ({ pool } = await import('../src/db/pool.js'));
    clients = await import('../src/db/queries/clients.js');
    clientDocuments = await import('../src/db/queries/clientDocuments.js');
    clientFiles = await import('../src/db/queries/clientFiles.js');
    messages = await import('../src/db/queries/messages.js');
    scheduledJobs = await import('../src/db/queries/scheduledJobs.js');
    agentInstances = await import('../src/db/queries/agentInstances.js');
    auditEvents = await import('../src/db/queries/auditEvents.js');
    plan = await import('../src/agents/declarationOfCapital/plan.js');
    const { rows } = await pool.query<{ id: string }>(`INSERT INTO users (email, name) VALUES ($1, 'annual step test') RETURNING id`, [`step-owner-${stamp}@test.invalid`]);
    userId = rows[0]!.id;
    instanceId = (await agentInstances.enableInstance(userId, 'annual_report_assistant')).id;
    const waSenders = await import('../src/db/queries/waSenders.js');
    await waSenders.upsertForInstance(instanceId, `+1556${String(stamp).slice(-7)}`);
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

  test('two employers on one open line give the same list in one step and in two', async () => {
    const said = 'עבדתי באינטל ובבנק לאומי';
    const open = [{ name: 'טופס 106', type: 'ar_form_106', status: 'unresolved' as const }];
    const addOf = (client: Awaited<ReturnType<typeof newClient>>, employer: string) =>
      add({ document_id: client.documents[0]!.id, name: `טופס 106 לשנת 2025 - ${employer}`, evidence_message_id: client.messageId, evidence_quote: said });
    const expected = ['טופס 106 לשנת 2025 - אינטל · pending', 'טופס 106 לשנת 2025 - בנק לאומי · pending'].sort();

    const together = await newClient(said, open);
    const one = await (await startRun(together.id, noCheck))(addOf(together, 'אינטל'), addOf(together, 'בנק לאומי'));
    assert.deepEqual(await listOf(together.id), expected);
    // Each call is answered with its own document.
    const ids = new Map((await clientDocuments.listForClient(together.id)).map((d) => [d.name, d.id]));
    assert.equal(one.results[0]!.includes(ids.get('טופס 106 לשנת 2025 - אינטל')!), true);
    assert.equal(one.results[1]!.includes(ids.get('טופס 106 לשנת 2025 - בנק לאומי')!), true);

    const apart = await newClient(said, open);
    const step = await startRun(apart.id, noCheck);
    await step(addOf(apart, 'אינטל'));
    await step(addOf(apart, 'בנק לאומי'));
    assert.deepEqual(await listOf(apart.id), expected);

    // One trace step per call, under the tool's own name.
    let steps = await auditEvents.listForClientAction(apart.id, 'add_required_document_to_client_list');
    // The trace is written beside the run, not inside it.
    for (let i = 0; i < 40 && steps.length < 2; i++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      steps = await auditEvents.listForClientAction(apart.id, 'add_required_document_to_client_list');
    }
    assert.equal(steps.length, 2);
  });

  test('three files of three companies on one line are split, checked in one batch, and each call gets its own outcome', async () => {
    const client = await newClient('מצרף', [{ name: 'קרן השתלמות', type: 'ar_study_fund', status: 'pending' }]);
    const line = client.documents[0]!.id;
    const file = (issuer: string) => newFile(client.id, client.messageId, { issuer_name: issuer, document_type: 'ar_study_fund', matched_document_id: line });
    const files = [await file('הראל'), await file('מגדל'), await file('מיטב')];
    const batches: string[][] = [];
    const step = await startRun(client.id, fixedCheck(batches, new Set([files[1]!])));
    const { results, ended } = await step(...files.map((id) => attach(id, line)));

    assert.equal(ended, false);
    assert.equal(batches.length, 1);
    assert.equal(new Set(batches[0]).size, 3);
    assert.match(results[0]!, /APPROVED/);
    assert.match(results[1]!, /REJECTED.*2023/s);
    assert.match(results[2]!, /APPROVED/);
    const documents = await clientDocuments.listForClient(client.id);
    assert.deepEqual(documents.map((d) => d.status).sort(), ['approved', 'approved', 'pending']);
    const linked = new Map((await clientFiles.listForClient(client.id)).map((f) => [f.id, f.client_document_id]));
    assert.equal(new Set(files.map((id) => linked.get(id))).size, 3);
    assert.equal(documents.find((d) => d.status === 'pending')!.name.includes('מגדל'), true);
  });

  test('a message beside a rejected file stores no draft and plans nothing; the message of the next step is planned', async () => {
    const client = await newClient('הנה הטופס', [{ name: 'טופס 106 לשנת 2025 - אינטל', type: 'ar_form_106', status: 'pending' }]);
    const line = client.documents[0]!.id;
    const file = await newFile(client.id, client.messageId, { document_type: 'ar_form_106', matched_document_id: line });
    const step = await startRun(client.id, fixedCheck([], new Set([file])));

    const first = await step(attach(file, line), say('קיבלתי, הכול תקין!'));
    assert.equal(first.ended, false);
    assert.match(first.results[0]!, /REJECTED/);
    assert.match(first.results[1]!, /^refused: .*the only call of its step/);
    assert.deepEqual(await drafts(client.id), []);
    assert.equal(await scheduledJobs.getForClient(client.id), null);

    const second = await step(say('הטופס שקיבלתי הוא של 2023. אפשר לשלוח את זה של 2025?'));
    assert.equal(second.ended, true);
    const [draft, ...more] = await drafts(client.id);
    assert.equal(more.length, 0);
    assert.equal(draft!.status, 'draft');
    assert.equal(draft!.body, 'הטופס שקיבלתי הוא של 2023. אפשר לשלוח את זה של 2025?');
    assert.notEqual(await scheduledJobs.getForClient(client.id), null);
  });
});
