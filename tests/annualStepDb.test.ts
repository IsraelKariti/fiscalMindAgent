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
import { add, attach, say, stayQuiet } from './annualRunHelper.js';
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
  type Judge = NonNullable<Parameters<typeof plan.startRunWithoutModel>[2]>;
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
  const startRun = async (clientId: string, verify: Verify, judge?: Judge): Promise<(...calls: ToolCall[]) => Promise<{ results: string[]; ended: boolean }>> => {
    const step = await plan.startRunWithoutModel(
      { instance: await agentInstances.getById(instanceId), client: (await clients.getById(clientId))!, accountant: null, hints: { hold: true, trigger: 'client_message' } } as Parameters<typeof plan.startRunWithoutModel>[0],
      verify,
      judge ?? null,
    );
    return async (...calls) => {
      const out = await step(calls);
      return { results: out.results.map((r) => r.output), ended: out.ended };
    };
  };
  const listOf = async (clientId: string) => (await clientDocuments.listForClient(clientId)).map((d) => `${d.name} · ${d.status}`).sort();
  const drafts = async (clientId: string) => (await messages.listFullThreadForClient(clientId)).filter((m) => m.direction === 'outbound');
  const noCheck: Verify = async () => assert.fail('no file was received, so nothing is checked');
  /** The rows of one step of the trace; the trace is written beside the run, so the rows are waited for. */
  const stepsOf = async (clientId: string, action: string, count: number) => {
    let steps = await auditEvents.listForClientAction(clientId, action);
    for (let i = 0; i < 40 && steps.length < count; i++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      steps = await auditEvents.listForClientAction(clientId, action);
    }
    return steps;
  };
  const checksOf = (step: { detail: Record<string, unknown> }) => (step.detail['checks'] as { key: string; passed: boolean | null; note: string | null }[]).map((c) => [c.key, c.passed, c.note]);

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
    // openspec `conversation-trace`: each step holds the call as the model sent it.
    const sent = [addOf(apart, 'אינטל').args, addOf(apart, 'בנק לאומי').args] as { name: string }[];
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
    assert.deepEqual((steps.map((s) => s.detail['args']) as { name: string }[]).sort(byName), [...sent].sort(byName));
    assert.equal(steps.some((s) => 'refusedBy' in s.detail), false);

    // A call the code refuses: its step holds the call as sent and the check that refused it.
    const again = await step(addOf(apart, 'אינטל'));
    assert.match(again.results[0]!, /^refused: /);
    const refusedStep = (await stepsOf(apart.id, 'add_required_document_to_client_list', 3)).find((s) => s.detail['refused'] === true)!;
    assert.deepEqual(refusedStep.detail['args'], addOf(apart, 'אינטל').args);
    assert.equal(refusedStep.detail['refusedBy'], 'annual_add_name_not_on_list');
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

  // openspec `message-judge`: the judge sits between the code checks of a message and its scheduling.
  test('the message judge in blocking mode refuses a message; the next message is judged again and is planned', async () => {
    const { recordAudit } = await import('../src/audit/audit.js');
    const client = await newClient('שלחתי את הטופס', [{ name: 'טופס 106 לשנת 2025 - אינטל', type: 'ar_form_106', status: 'pending' }]);
    const BAD = 'תודה, הטופס אושר. כפי שסיכמנו בטלפון, אין צורך בשום מסמך נוסף.';
    const GOOD = 'תודה. עדיין חסר טופס 106 לשנת 2025 מאינטל.';
    const asked: { message: string; calls: number; turn: number; input: string }[] = [];
    const judge: Judge = {
      modeOf: async () => 'blocking',
      record: recordAudit,
      ask: async (input, log) => {
        asked.push({ message: input.message, calls: input.calls.length, turn: log.planTurn, input: input.plannerInput });
        const pass = (key: string) => ({ key, result: 'passed', reason: 'fine', evidence: '' });
        const judgments =
          input.message === BAD
            ? [{ key: 'grounded', result: 'failed', reason: 'No phone call is in the input.', evidence: 'כפי שסיכמנו בטלפון' }, pass('asks_open_only'), pass('reports_file_results')]
            : ['grounded', 'asks_open_only', 'reports_file_results'].map(pass);
        return { raw: { judgments }, token: 'a1b2c3d4' };
      },
    };
    const step = await startRun(client.id, noCheck, judge);

    const first = await step(say(BAD));
    assert.equal(first.ended, false);
    assert.match(first.results[0]!, /^refused: send_free_text_whatsapp_message_to_client: the message judge failed grounded: No phone call is in the input\. \(quote: "כפי שסיכמנו בטלפון"\)/);
    assert.deepEqual(await drafts(client.id), []);
    assert.equal(await scheduledJobs.getForClient(client.id), null);

    const second = await step(say(GOOD));
    assert.equal(second.ended, true);
    const [draft, ...more] = await drafts(client.id);
    assert.equal(more.length, 0);
    assert.equal(draft!.body, GOOD);

    // The judge read each message once, in its own turn; the second call also read the refused call of turn 1.
    assert.deepEqual(asked.map((a) => [a.message, a.turn, a.calls]), [[BAD, 1, 0], [GOOD, 2, 1]]);

    // One judge step per judged message, with the turn, the outcome and one entry per judgment.
    const judged = await stepsOf(client.id, 'validate_message_judge', 2);
    assert.deepEqual(judged.map((s) => [s.detail['turn'], s.detail['outcome'], s.detail['mode'], s.detail['refusalsInRun'], s.detail['result']]), [
      [1, 'refused', 'blocking', 1, true],
      [2, 'scheduled', 'blocking', 1, true],
    ]);
    assert.deepEqual(checksOf(judged[0]!).map(([key, passed]) => [key, passed]), [['judgments_complete', true], ['grounded', false], ['asks_open_only', true], ['reports_file_results', true]]);

    // The turn's own row lists the judge, and a judge refusal adds no failed code rule.
    const turns = await stepsOf(client.id, 'validate_message', 2);
    assert.deepEqual(turns.map((s) => [s.detail['turn'], s.detail['result']]), [[1, false], [2, true]]);
    assert.deepEqual(checksOf(turns[0]!), [['tool_calls', true, null], ['message_judge', false, 'grounded']]);
    assert.deepEqual(checksOf(turns[1]!).map(([key, passed]) => [key, passed]), [['tool_calls', true], ['business_rules', true], ['message_judge', true], ['ending', true]]);

    // The check of the calls has its own row per turn (openspec `code-gates`), written before the list of the turn.
    const callChecks = await stepsOf(client.id, 'validate_tool_calls', 2);
    assert.deepEqual(callChecks.map((s) => [s.detail['turn'], s.detail['result'], checksOf(s)]), [
      [1, true, [['tool_calls', true, null]]],
      [2, true, [['tool_calls', true, null]]],
    ]);
    assert.ok(callChecks[0]!.occurred_at <= turns[0]!.occurred_at, 'turn 1: validate_tool_calls is written before validate_message');
  });

  test('a run with no judge, and a judge that is off, plan the message with no judge row', async () => {
    const client = await newClient('תודה', [{ name: 'טופס 106 לשנת 2025 - אינטל', type: 'ar_form_106', status: 'pending' }]);
    let asked = 0;
    const off: Judge = { modeOf: async () => 'off', record: () => assert.fail('no judge step in mode off'), ask: async () => { asked += 1; return { raw: {}, token: '' }; } };
    const done = await (await startRun(client.id, noCheck, off))(say('תודה. עדיין חסר טופס 106 לשנת 2025 מאינטל.'));
    assert.equal(done.ended, true);
    assert.equal(asked, 0);
    assert.equal((await drafts(client.id)).length, 1);
    const [turn] = await stepsOf(client.id, 'validate_message', 1);
    assert.deepEqual(checksOf(turn!).map(([key]) => key), ['tool_calls', 'business_rules', 'ending']);
    assert.deepEqual(await auditEvents.listForClientAction(client.id, 'validate_message_judge'), []);

    // A turn that writes no message: the judge is not asked, even in blocking mode.
    const quiet = await newClient('תודה', [{ name: 'טופס 106 לשנת 2025 - אינטל', type: 'ar_form_106', status: 'pending' }]);
    const blocking: Judge = { modeOf: async () => 'blocking', record: () => assert.fail('no judge step without a message'), ask: async () => assert.fail('no judge call without a message') };
    assert.equal((await (await startRun(quiet.id, noCheck, blocking))(stayQuiet)).ended, true);
    const [quietTurn] = await stepsOf(quiet.id, 'validate_message', 1);
    assert.ok(!checksOf(quietTurn!).some(([key]) => key === 'message_judge'));
    assert.deepEqual(await auditEvents.listForClientAction(quiet.id, 'validate_message_judge'), []);
  });

  test('the cost of a draft is the cost of its planner call and of the judge call of the same run', async () => {
    const llmCalls = await import('../src/db/queries/llmCalls.js');
    const draftOutcomes = await import('../src/db/queries/draftOutcomes.js');
    const { randomUUID } = await import('node:crypto');
    const client = await newClient('שלום', []);
    const planRunId = randomUUID();
    const row = (purpose: string, cost: number, planTurn?: number) => ({
      userId, agentInstanceId: instanceId, clientId: client.id, clientFileId: null, planRunId, ...(planTurn ? { planTurn } : {}), appVersion: 'test', purpose, provider: 'anthropic',
      fallbackFromModel: null, fallbackFromProvider: null, fallbackReason: null, model: 'claude-haiku-5-5', status: 'ok' as const, error: null, attempts: 1, durationMs: 10,
      inputTokens: 1000, outputTokens: 100, thinkingTokens: 0, cachedTokens: 0, cacheWriteTokens: 0, cacheWritePricePerToken: null, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0,
      cacheWrite5mPricePerToken: null, cacheWrite1hPricePerToken: null, cacheTtl: null, rawUsage: null, inputPricePerToken: null, outputPricePerToken: null, thinkingPricePerToken: null,
      cachedPricePerToken: null, cost, request: {}, response: null,
    });
    await llmCalls.insert(row('planner', 0.05));
    const judgeCallId = await llmCalls.insert(row('message_judge', 0.01, 2));
    await messages.insertDraft(client.id, { channel: 'whatsapp', subject: '', body: 'שלום', planTrigger: 'client_message', planRunId });

    const mine = (await draftOutcomes.listForInstance(instanceId, new Date(stamp - 86_400_000), new Date(Date.now() + 86_400_000))).filter((d) => d.client_id === client.id);
    assert.equal(mine.length, 1);
    assert.ok(Math.abs(mine[0]!.cost! - 0.06) < 1e-9, String(mine[0]!.cost));
    // The judge call keeps the turn it belongs to.
    assert.equal((await llmCalls.getById(judgeCallId))!.plan_turn, 2);
  });
});
