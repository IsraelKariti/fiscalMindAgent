/**
 * The data pages for analysis against a real database (openspec
 * `analysis-data`): the approved columns of every page, that no personal value
 * of a client ever appears in a reply, the values the pages compute, the
 * filters and the paging, the time limit, and who may read what. Runs only
 * through `npm run test:db` (or with DB_TESTS=1) against the local stack's
 * DATABASE_URL with migration 118 applied. Not part of `npm test`, which never
 * opens a database.
 *
 * Every person it creates has a unique @test.invalid address and is deleted at
 * the end with his agents, clients, messages, documents, files and downloads.
 * Its LLM calls are deleted by client. Its steps stay: `audit_events` is
 * append-only (the other database tests leave theirs too).
 *
 * The handlers are called with a plain request object, behind the same guard
 * router.ts gives each route (tests/analysisDataPaging.test.ts checks that the
 * route of a page names the permission of its definition).
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import type { Request, RequestHandler, Response } from 'express';

const enabled = process.env['DB_TESTS'] === '1' || process.env['npm_lifecycle_event'] === 'test:db';

/**
 * The approved columns of every data page, in the order of the reply. A column
 * is added to a page only together with a line here (and in
 * docs/analysis-data.md): it must be an id, a code of a fixed list, a yes/no,
 * a date, a number or a cost. Never a name, a free text or a whole JSON value.
 */
const APPROVED: Record<string, string[]> = {
  'llm-calls': [
    'id', 'createdAt', 'startedAt', 'accountantId', 'agentInstanceId', 'clientId', 'fileId', 'messageId', 'planRunId', 'planTurn',
    'appVersion', 'stage', 'provider', 'model', 'status', 'attempts', 'durationMs', 'inputTokens', 'outputTokens', 'thinkingTokens',
    'cachedTokens', 'cacheWriteTokens', 'cacheWrite5mTokens', 'cacheWrite1hTokens', 'cacheTtl', 'cost', 'fallbackFromProvider',
    'fallbackFromModel', 'fallbackReason',
  ],
  agents: ['id', 'accountantId', 'agentType', 'enabled', 'taxYear', 'collectionWindowDays', 'firstMessageApproval', 'createdAt'],
  clients: [
    'id', 'agentInstanceId', 'accountantId', 'isTest', 'goalStatus', 'paused', 'adminPaused', 'waEnabled', 'taxYear', 'dueDate',
    'createdAt', 'deletedAt', 'questionnaireApprovedAt', 'waOptedInAt', 'waOptedOutAt', 'declinedAt', 'overdueStoppedAt',
    'handoffNoticeSentAt', 'goalCompletedAt',
  ],
  messages: [
    'id', 'clientId', 'agentInstanceId', 'accountantId', 'direction', 'channel', 'status', 'reviewStatus', 'planTrigger', 'planRunId',
    'isTemplate', 'wasBlocked', 'createdAt', 'scheduledFor', 'heldAt', 'sentAt', 'discardedAt', 'discardReason',
  ],
  documents: [
    'id', 'clientId', 'agentInstanceId', 'accountantId', 'typeKey', 'paperKey', 'status', 'replacedBy', 'closedBy', 'checkPassed',
    'checkAttempts', 'checkStalled', 'checkedAt', 'createdAt', 'updatedAt',
  ],
  'document-events': ['eventId', 'occurredAt', 'action', 'clientId', 'agentInstanceId', 'accountantId', 'documentId'],
  files: [
    'id', 'clientId', 'agentInstanceId', 'accountantId', 'messageId', 'documentId', 'parentFileId', 'source', 'isSplitParent',
    'contentType', 'sizeBytes', 'pages', 'analysisStatus', 'documentType', 'documentPaper', 'createdAt', 'analyzedAt',
  ],
  'website-downloads': [
    'id', 'clientId', 'agentInstanceId', 'accountantId', 'documentId', 'provider', 'status', 'taxYear', 'otpAttempts', 'documentKeys',
    'failureCode', 'createdAt', 'otpRequestedAt', 'deliveredAt', 'updatedAt',
  ],
};

interface Reply {
  page?: string;
  columns?: string[];
  rows?: Record<string, unknown>[];
  next?: string | null;
  pages?: { name: string; columns: { name: string }[] }[];
  error?: string;
  code?: string;
  parameter?: string;
}

interface Answer {
  status: number;
  body: Reply | null;
}

/** Runs the handlers in order, as the router does, until one answers. */
async function run(handlers: RequestHandler[], req: Partial<Request>): Promise<Answer> {
  const answer: Answer = { status: 200, body: null };
  const res = {
    locals: {},
    status(code: number) {
      answer.status = code;
      return res;
    },
    json(body: Reply) {
      answer.body = body;
      return res;
    },
    on() {
      return res;
    },
  } as unknown as Response;
  const request = { headers: {}, query: {}, params: {}, body: {}, ...req, res } as Request;
  for (const handler of handlers) {
    let next = false;
    await handler(request, res, (err?: unknown) => {
      if (err) throw err;
      next = true;
    });
    if (!next) break;
  }
  return answer;
}

describe('the data pages for analysis (DB)', { skip: enabled ? false : 'run with `npm run test:db` against the local database' }, () => {
  let pool: typeof import('../src/db/pool.js')['pool'];
  let users: typeof import('../src/db/queries/users.js');
  let userPermissions: typeof import('../src/db/queries/userPermissions.js');
  let guards: typeof import('../src/api/requireAdmin.js');
  let analysis: typeof import('../src/api/analysisData/index.js');
  let runner: typeof import('../src/api/analysisData/run.js');
  let handlers: typeof import('../src/api/analysisDataAdmin.js');
  let fetchTypes: typeof import('../src/agents/declarationOfCapital/documentFetch/types.js');

  const stamp = Date.now();
  const emails: string[] = [];
  /**
   * The personal values of the seeded client. Each is shaped like a code (one
   * word of letters and digits), so only the choice of the columns keeps it
   * out of a reply, not the shape check of the values.
   */
  const marker = (tag: string): string => `MARK${tag}${stamp}`;
  const MARKERS: string[] = [];
  const mark = (tag: string): string => {
    const value = marker(tag);
    MARKERS.push(value);
    return value;
  };
  /**
   * A free text in a column that holds a code of a list of the code (a type
   * key, a document type): the write path never stores one, and the reply
   * turns it into `other` if one is ever there.
   */
  const freeText = (tag: string): string => `Dana Levi ${mark(tag)}`;

  let full: string;
  let usageOnly: string;
  let usageAndDownloads: string;
  let screenOnly: string;
  let plain: string;
  let accountant: string;
  let otherAccountant: string;
  let agent: string;
  let otherAgent: string;
  let client: string;
  let pendingClient: string;
  let completeNoStep: string;
  let testClient: string;
  let deletedClient: string;
  let otherClient: string;
  const docs: string[] = [];
  let collectedStep: string;

  const person = async (tag: string, name = tag): Promise<string> => {
    const email = `${tag}-${stamp}@test.invalid`;
    emails.push(email);
    return (await users.signInByEmail({ googleSub: `sub-${tag}-${stamp}`, email, name, pictureUrl: null })).id;
  };
  const grant = (id: string, keys: string[]): Promise<void> => userPermissions.replaceAccess(id, { admin: true, fullAdmin: false, permissions: keys, grantedBy: null });
  const one = async (sql: string, values: unknown[]): Promise<string> => (await pool.query<{ id: string }>(sql, values)).rows[0]!.id;

  /** One request of a data page by a signed-in person, behind the guard of its route. */
  const read = (userId: string, name: string, query: Record<string, string> = {}): Promise<Answer> => {
    const page = analysis.dataPage(name)!;
    return run([guards.requirePermission(page.permission), handlers.adminReadAnalysisData(name)], {
      realUserId: userId,
      userId,
      method: 'GET',
      path: `/admin/analysis-data/${name}`,
      query,
    });
  };
  const list = (userId: string): Promise<Answer> =>
    run([guards.requireAnyAdmin, handlers.adminListAnalysisData], { realUserId: userId, userId, method: 'GET', path: '/admin/analysis-data' });
  /** Every row of a page for the filters, read reply after reply until `next` is null. */
  const readAll = async (name: string, query: Record<string, string> = {}): Promise<{ rows: Record<string, unknown>[]; replies: number }> => {
    const rows: Record<string, unknown>[] = [];
    let next: string | null = null;
    let replies = 0;
    do {
      const answer: Answer = await read(full, name, next ? { ...query, after: next } : query);
      assert.equal(answer.status, 200, `${name}: ${JSON.stringify(answer.body)}`);
      rows.push(...answer.body!.rows!);
      next = answer.body!.next ?? null;
      replies++;
      assert.ok(replies < 500, `${name}: the reading does not end`);
    } while (next);
    return { rows, replies };
  };
  const mine = (): Record<string, string> => ({ accountantId: accountant });

  before(async () => {
    ({ pool } = await import('../src/db/pool.js'));
    users = await import('../src/db/queries/users.js');
    userPermissions = await import('../src/db/queries/userPermissions.js');
    guards = await import('../src/api/requireAdmin.js');
    analysis = await import('../src/api/analysisData/index.js');
    runner = await import('../src/api/analysisData/run.js');
    handlers = await import('../src/api/analysisDataAdmin.js');
    fetchTypes = await import('../src/agents/declarationOfCapital/documentFetch/types.js');

    full = await person('ad-full');
    usageOnly = await person('ad-usage');
    usageAndDownloads = await person('ad-two');
    screenOnly = await person('ad-screen');
    plain = await person('ad-plain');
    await userPermissions.replaceAccess(full, { admin: true, fullAdmin: true, permissions: [], grantedBy: null });
    await grant(usageOnly, ['data.usage']);
    await grant(usageAndDownloads, ['data.usage', 'data.downloads']);
    await grant(screenOnly, ['screen.usage']);

    // The accountant whose data is read: his name and his address are personal values too.
    accountant = await person(mark('accmail').toLowerCase(), mark('AccName'));
    MARKERS.push(`${marker('accmail').toLowerCase()}-${stamp}@test.invalid`);
    otherAccountant = await person('ad-other-accountant');
    agent = await one(
      `INSERT INTO agent_instances (user_id, agent_type, name, settings, tax_year, created_at)
       VALUES ($1, 'declaration_of_capital', $2, $3, 2025, '2020-03-01T08:00:00Z') RETURNING id`,
      [accountant, mark('AgentName'), JSON.stringify({ signature: mark('AgentSetting') })],
    );
    otherAgent = await one(`INSERT INTO agent_instances (user_id, agent_type, name, created_at) VALUES ($1, 'declaration_of_capital', 'other', '2020-03-01T08:00:00Z') RETURNING id`, [otherAccountant]);

    const addClient = (owner: string, ofAgent: string, extra: { name?: string; fields?: object; goal?: string; test?: boolean; deletedAt?: string | null; createdAt: string }): Promise<string> =>
      one(
        `INSERT INTO clients (user_id, agent_instance_id, name, email_address, phone, wa_phone, occupation, company, notes, agent_fields, goal_status, is_test, deleted_at, created_at, waiting_reason)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING id`,
        [
          owner,
          ofAgent,
          extra.name ?? 'client',
          `${randomUUID()}@test.invalid`,
          null,
          null,
          null,
          null,
          null,
          JSON.stringify(extra.fields ?? {}),
          extra.goal ?? 'pending',
          extra.test ?? false,
          extra.deletedAt ?? null,
          extra.createdAt,
          null,
        ],
      );
    client = await addClient(accountant, agent, {
      name: mark('ClientName'),
      goal: 'complete',
      createdAt: '2020-03-02T08:00:00Z',
      fields: {
        tax_year: 2025,
        due_date: '2020-06-30',
        declined_at: '2020-03-09T10:00:00.000Z',
        overdue_stopped_at: '2020-03-10T10:00:00.000Z',
        handoff_notice_sent_at: '2020-03-11T10:00:00.000Z',
        id_number: mark('IdNumber'),
        file_number: mark('FileNumber'),
        marital_status: mark('Marital'),
        tax_advisor: mark('Advisor'),
        spouse: { name: mark('SpouseName'), id_number: mark('SpouseId') },
        form_answers: { q1: mark('FormAnswer') },
      },
    });
    await pool.query(`UPDATE clients SET email_address = $2, phone = $3, wa_phone = $4, occupation = $5, company = $6, notes = $7, waiting_reason = $8, questionnaire_approved_at = '2020-03-03T09:00:00Z' WHERE id = $1`, [
      client,
      `${mark('clientmail').toLowerCase()}@test.invalid`,
      mark('Phone'),
      mark('WaPhone'),
      mark('Occupation'),
      mark('Company'),
      mark('Notes'),
      mark('WaitingReason'),
    ]);
    pendingClient = await addClient(accountant, agent, { createdAt: '2020-03-02T09:00:00Z', fields: { tax_year: 'next year', due_date: 'soon', declined_at: 'yesterday' } });
    completeNoStep = await addClient(accountant, agent, { goal: 'complete', createdAt: '2020-03-02T10:00:00Z' });
    testClient = await addClient(accountant, agent, { test: true, createdAt: '2020-03-02T11:00:00Z' });
    deletedClient = await addClient(accountant, agent, { deletedAt: '2020-03-20T08:00:00Z', createdAt: '2020-03-02T12:00:00Z' });
    otherClient = await addClient(otherAccountant, otherAgent, { createdAt: '2020-03-02T08:00:00Z' });

    // Messages: three of them share one moment to the microsecond, so only the id tells them apart.
    const addMessage = (ofClient: string, direction: string, status: string, createdAt: string, extra: Record<string, unknown> = {}): Promise<string> =>
      one(
        `INSERT INTO messages (client_id, direction, status, subject, body, reasoning, provider_message_id, channel, created_at, sent_at, discarded_at, discard_reason, plan_trigger, wa_content_sid, wa_content_variables, blocked, question_key, offered_options)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'whatsapp', $8, $9, $10, $11, $12, $13, $14, $15, $16, $17) RETURNING id`,
        [
          ofClient,
          direction,
          status,
          marker('Subject'),
          marker('Body'),
          marker('Reasoning'),
          `${marker('ProviderMessage')}-${randomUUID()}`,
          createdAt,
          extra['sentAt'] ?? null,
          extra['discardedAt'] ?? null,
          extra['discardReason'] ?? null,
          extra['planTrigger'] ?? null,
          extra['template'] ? marker('ContentSid') : null,
          extra['template'] ? JSON.stringify({ 1: marker('TemplateVariable') }) : null,
          extra['blocked'] ? JSON.stringify({ detector: 'regex', kind: marker('BlockKind'), evidence: marker('BlockEvidence') }) : null,
          extra['template'] ? marker('QuestionKey') : null,
          extra['template'] ? JSON.stringify([marker('OfferedOption')]) : null,
        ],
      );
    for (const tag of ['Subject', 'Body', 'Reasoning', 'ProviderMessage', 'ContentSid', 'TemplateVariable', 'BlockKind', 'BlockEvidence', 'QuestionKey', 'OfferedOption']) MARKERS.push(marker(tag));
    const inbound = await addMessage(client, 'inbound', 'received', '2020-03-03T08:00:00Z', { blocked: true });
    await addMessage(client, 'outbound', 'sent', '2020-03-04T08:00:00Z', { sentAt: '2020-03-04T08:00:05Z', planTrigger: 'client_message', template: true });
    await addMessage(client, 'outbound', 'draft', '2020-03-05T08:00:00Z', { discardedAt: '2020-03-05T09:00:00Z', discardReason: 'client_message' });
    for (let i = 0; i < 3; i++) await addMessage(client, 'outbound', 'sent', '2020-03-06T10:00:00.123456Z', { sentAt: '2020-03-06T10:00:01Z' });
    await addMessage(client, 'outbound', 'sent', '2020-03-06T10:00:00.123457Z', { sentAt: '2020-03-06T10:00:01Z' });
    await addMessage(pendingClient, 'inbound', 'received', '2020-03-07T08:00:00Z');
    await addMessage(otherClient, 'inbound', 'received', '2020-03-03T08:00:00Z');

    // Documents: the stored evidence and the stored check hold quotes, names and fields read from a file.
    const addDocument = (ofClient: string, createdAt: string, extra: { status?: string; type?: string | null; evidence?: object | null; verification?: object | null } = {}): Promise<string> =>
      one(
        `INSERT INTO client_documents (client_id, name, description, status, type_key, paper_key, resolution_evidence, verification, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [
          ofClient,
          marker('DocumentName'),
          marker('DocumentDescription'),
          extra.status ?? 'pending',
          extra.type === undefined ? 'pension_annual' : extra.type,
          null,
          extra.evidence ? JSON.stringify(extra.evidence) : null,
          extra.verification ? JSON.stringify(extra.verification) : null,
          createdAt,
        ],
      );
    for (const tag of ['DocumentName', 'DocumentDescription']) MARKERS.push(marker(tag));
    docs.push(
      await addDocument(client, '2020-03-03T08:00:00Z', {
        status: 'approved',
        evidence: { source: 'form', question: mark('EvidenceQuestion'), quote: mark('EvidenceQuote') },
        verification: { passed: true, attempts: 2, verified_at: '2020-03-08T12:00:00.000Z', file_id: randomUUID(), reasons: [mark('CheckReason')], extracted: { holder: mark('ExtractedHolder') }, checks: [{ text: mark('CheckText') }] },
      }),
      await addDocument(client, '2020-03-03T08:00:01Z', { status: 'not_required', evidence: { message_id: inbound, quote: mark('OldQuote') } }),
      await addDocument(client, '2020-03-03T08:00:02Z', { status: 'collected', evidence: { source: mark('OddSource') }, verification: { passed: false, attempts: 'many', stalled: true, verified_at: mark('NotADate') } }),
      await addDocument(client, '2020-03-03T08:00:03Z', { type: freeText('OddType') }),
    );
    await addDocument(otherClient, '2020-03-03T08:00:00Z');

    // Files: one the client sent, one the platform downloaded, and one of each cut into a child.
    const addFile = (ofClient: string, attachment: string, createdAt: string, extra: Record<string, unknown> = {}): Promise<string> =>
      one(
        `INSERT INTO client_files (client_id, message_id, client_document_id, provider_attachment_id, blob_key, filename, label, content_type, size_bytes, sha256, created_at, analysis_status, analysis, analyzed_at, parent_file_id, page_from, page_to, page_list, blocked)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19) RETURNING id`,
        [
          ofClient,
          extra['messageId'] ?? null,
          extra['documentId'] ?? null,
          attachment,
          `${marker('BlobKey')}/${randomUUID()}`,
          marker('FileName'),
          marker('FileLabel'),
          extra['contentType'] ?? 'application/pdf',
          1234,
          marker('Sha'),
          createdAt,
          extra['status'] ?? 'done',
          extra['analysis'] === null ? null : JSON.stringify(extra['analysis'] ?? { document_kind: marker('DocumentKind'), summary: marker('Summary'), subject_name: marker('SubjectName'), issuer_name: marker('IssuerName'), document_type: 'pension_annual', document_paper: null }),
          extra['status'] === 'pending' ? null : '2020-03-04T09:00:00Z',
          extra['parent'] ?? null,
          extra['parent'] ? 2 : null,
          extra['parent'] ? 4 : null,
          extra['pageList'] ?? null,
          extra['blocked'] ? JSON.stringify({ detector: 'llm', kind: null, evidence: marker('FileBlockEvidence') }) : null,
        ],
      );
    for (const tag of ['BlobKey', 'FileName', 'FileLabel', 'Sha', 'DocumentKind', 'Summary', 'SubjectName', 'IssuerName', 'FileBlockEvidence']) MARKERS.push(marker(tag));
    const upload = await addFile(client, `MM${marker('Attachment')}a`, '2020-03-04T08:00:00Z', { messageId: inbound, documentId: docs[0], status: 'split', analysis: null });
    MARKERS.push(marker('Attachment'));
    await addFile(client, `split-${stamp}-a`, '2020-03-04T08:00:01Z', { parent: upload });
    const download = await addFile(client, `documentfetch-${stamp}-a`, '2020-03-04T08:00:02Z', { status: 'not_needed', analysis: null, contentType: `application/pdf; name=${mark('ContentTypeName')}` });
    await addFile(client, `cut-${stamp}-b`, '2020-03-04T08:00:03Z', { parent: download, pageList: [1, 3, 5, 7, 9], analysis: { document_type: freeText('OddDocumentType'), summary: marker('Summary') }, blocked: true });
    await addFile(client, `taxfetch-${stamp}-c`, '2020-03-04T08:00:04Z', { status: 'pending', contentType: 'image/jpeg' });
    await addFile(otherClient, `MM${stamp}other`, '2020-03-04T08:00:00Z');

    // LLM calls: the request, the answer and the error hold everything the model was told about the client.
    const addCall = (ofClient: string | null, owner: string | null, ofAgent: string | null, createdAt: string, extra: Record<string, unknown> = {}): Promise<string> =>
      one(
        `INSERT INTO llm_calls (created_at, user_id, agent_instance_id, client_id, purpose, provider, model, status, error, attempts, duration_ms, input_tokens, output_tokens, cost, request, response, sent_bodies, raw_usage, cache_block_map, dedicated_key_hint, fallback_from_model, fallback_from_provider, fallback_reason, plan_run_id, plan_turn, app_version)
         VALUES ($1, $2, $3, $4, $5, 'anthropic', 'claude-test-1', $6, $7, 1, $8, 1000, 200, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, 1, 'abc1234') RETURNING id`,
        [
          createdAt,
          owner,
          ofAgent,
          ofClient,
          extra['purpose'] ?? 'planner',
          extra['error'] ? 'error' : 'ok',
          extra['error'] ? marker('CallError') : null,
          extra['durationMs'] === undefined ? 4000 : extra['durationMs'],
          extra['cost'] ?? 0.25,
          JSON.stringify({ system: marker('CallSystem'), messages: [{ role: 'user', content: marker('CallRequest') }] }),
          marker('CallResponse'),
          JSON.stringify([{ body: marker('CallSentBody') }]),
          JSON.stringify({ note: marker('CallRawUsage') }),
          JSON.stringify({ blocks: [marker('CallCacheBlock')] }),
          marker('KeyHint'),
          extra['fallbackReason'] ? 'gpt-test-1' : null,
          extra['fallbackReason'] ? 'openai' : null,
          extra['fallbackReason'] ?? null,
          extra['planRunId'] ?? null,
        ],
      );
    for (const tag of ['CallError', 'CallSystem', 'CallRequest', 'CallResponse', 'CallSentBody', 'CallRawUsage', 'CallCacheBlock', 'KeyHint']) MARKERS.push(marker(tag));
    const planRun = randomUUID();
    await addCall(client, accountant, agent, '2020-03-05T08:00:04Z', { planRunId: planRun, cost: 0.25 });
    await addCall(client, accountant, agent, '2020-03-05T09:00:00Z', { planRunId: planRun, cost: 0.5, fallbackReason: 'status 429' });
    await addCall(client, accountant, agent, '2020-03-06T08:00:00Z', { purpose: 'file_classification', error: true, fallbackReason: 'provider held', durationMs: null });
    await addCall(client, accountant, agent, '2020-03-06T09:00:00Z', { fallbackReason: `the provider said ${mark('FallbackText')}` });
    await addCall(pendingClient, accountant, agent, '2020-03-07T08:00:00Z', { fallbackReason: 'timeout' });
    await addCall(otherClient, otherAccountant, otherAgent, '2020-03-05T08:00:00Z');

    // Steps: the detail of a step holds the name of the client and of the document.
    const addStep = (action: string, occurredAt: string, ofClient: string, target: { type: string | null; id: string | null }, detail: object, ofAgent: string | null = agent): Promise<string> =>
      one(
        `INSERT INTO audit_events (occurred_at, actor_type, action, agent_instance_id, client_id, target_type, target_id, detail)
         VALUES ($1, 'agent', $2, $3, $4, $5, $6, $7) RETURNING id`,
        [occurredAt, action, ofAgent, ofClient, target.type, target.id, JSON.stringify({ clientName: marker('StepClientName'), name: marker('StepDocumentName'), ...detail })],
      );
    for (const tag of ['StepClientName', 'StepDocumentName']) MARKERS.push(marker(tag));
    const doc = (id: string) => ({ type: 'client_document', id });
    collectedStep = await addStep('document.collected', '2020-03-08T10:00:00Z', client, { type: 'client_document', id: null }, { documentIds: [docs[0], docs[1], docs[2]], names: [mark('StepListedName')] });
    await addStep('document.verified', '2020-03-08T12:00:00Z', client, doc(docs[0]!), { fileId: upload, issuer: mark('StepIssuer') });
    await addStep('document.verification_failed', '2020-03-08T13:00:00Z', client, doc(docs[2]!), { reasons: [mark('StepReason')] }, null);
    await addStep('document.status_changed', '2020-03-08T14:00:00Z', client, doc(mark('StepOddTarget')), { status: 'pending' });
    await addStep('document.pdf', '2020-03-08T15:00:00Z', client, { type: 'client', id: client }, {});
    await addStep('message.sent', '2020-03-08T16:00:00Z', client, { type: 'message', id: inbound }, {});
    await addStep('goal.completed', '2020-03-09T08:00:00Z', client, { type: null, id: null }, { agent: 'declaration_of_capital' });
    await addStep('goal.completed', '2020-03-12T08:00:00.250Z', client, { type: null, id: null }, { agent: 'declaration_of_capital' });
    await addStep('goal.completed', '2020-03-09T08:00:00Z', pendingClient, { type: null, id: null }, {});
    await addStep('document.verified', '2020-03-08T12:00:00Z', otherClient, doc(randomUUID()), {}, otherAgent);

    // Website downloads: the stored error can hold the answer of the site.
    const addDownload = (ofClient: string, status: string, createdAt: string, error: string | null, extra: Record<string, unknown> = {}): Promise<string> =>
      one(
        `INSERT INTO document_fetch_sessions (client_id, provider, client_document_id, status, tax_year, otp_attempts, error, document_keys, delivered_at, created_at)
         VALUES ($1, 'harel', $2, $3, 2025, 1, $4, $5, $6, $7) RETURNING id`,
        [ofClient, extra['documentId'] ?? null, status, error, extra['keys'] ?? ['pension_annual'], status === 'delivered' ? '2020-03-10T08:05:00Z' : null, createdAt],
      );
    const texts: [string, string | null][] = [
      ['delivered', null],
      ['failed', `${fetchTypes.NO_DOCUMENTS_ERROR_PREFIX}: none of the 3 files of ${mark('ErrorNoDocuments')}`],
      ['failed', `${fetchTypes.DETAILS_MISMATCH_ERROR_PREFIX} for ${mark('ErrorMismatch')}`],
      ['failed', 'otp rejected too many times'],
      ['failed', 'no portal credentials on file'],
      ['expired', 'otp not received in time'],
      ['expired', 'browser session was lost'],
      ['expired', 'worker restarted; browser session lost'],
      ['expired', 'otp submitted after session was lost'],
      ['failed', `browser runner responded 502: ${mark('ErrorOther')}`],
      ['failed', ''],
    ];
    for (const [i, [status, error]] of texts.entries()) {
      await addDownload(client, status, `2020-03-10T08:00:${String(i).padStart(2, '0')}Z`, error, i === 0 ? { documentId: docs[0], keys: ['pension_annual', freeText('OddDocumentKey'), 'other'] } : {});
    }
    await addDownload(otherClient, 'delivered', '2020-03-10T08:00:00Z', null);
  });

  after(async () => {
    const lower = emails.map((e) => e.toLowerCase());
    await pool.query('DELETE FROM llm_calls WHERE user_id IN (SELECT id FROM users WHERE lower(email) = ANY($1))', [lower]);
    await pool.query('DELETE FROM users WHERE lower(email) = ANY($1)', [lower]);
    await pool.end();
  });

  describe('the approved columns', () => {
    test('every data page returns exactly its approved columns, in their order, also with no row', async () => {
      assert.deepEqual(analysis.DATA_PAGES.map((p) => p.name).sort(), Object.keys(APPROVED).sort());
      for (const page of analysis.DATA_PAGES) {
        assert.deepEqual(page.columns.map((c) => c.name), APPROVED[page.name], `${page.name}: a column is added or removed only together with the approved list`);
        const idFilter = page.filters.clientId !== null ? 'clientId' : 'agentInstanceId';
        const empty = await read(full, page.name, { [idFilter]: randomUUID() });
        assert.equal(empty.status, 200, page.name);
        assert.deepEqual(empty.body, { page: page.name, columns: APPROVED[page.name], rows: [], next: null }, page.name);
        const some = await readAll(page.name, mine());
        assert.ok(some.rows.length > 0, `${page.name}: the seeded rows are returned`);
        for (const row of some.rows) assert.deepEqual(Object.keys(row), APPROVED[page.name], page.name);
      }
    });

    test('every column has an English line that says what it means', () => {
      for (const page of analysis.DATA_PAGES) {
        for (const column of page.columns) assert.ok(/^[\x20-\x7E]{10,}$/.test(column.meaning), `${page.name}.${column.name}`);
      }
    });
  });

  describe('no personal value', () => {
    test('no reply of any data page holds a personal value of the seeded client, his agent or his accountant', async () => {
      assert.ok(MARKERS.length > 60, `only ${MARKERS.length} personal values were seeded`);
      for (const page of analysis.DATA_PAGES) {
        const replies: string[] = [];
        for (const query of [mine(), ...(page.filters.clientId !== null ? [{ clientId: client }] : []), { agentInstanceId: agent }]) {
          const answer = await read(full, page.name, query);
          assert.equal(answer.status, 200, page.name);
          assert.ok(answer.body!.rows!.length > 0, `${page.name}: ${JSON.stringify(query)} returned no row, so it proves nothing`);
          replies.push(JSON.stringify(answer.body));
        }
        const text = replies.join('\n').toLowerCase();
        for (const value of MARKERS) assert.equal(text.includes(value.toLowerCase()), false, `${page.name} returned the personal value ${value}`);
      }
    });

    test('the list of the data pages holds no personal value either', async () => {
      const text = JSON.stringify((await list(full)).body).toLowerCase();
      for (const value of MARKERS) assert.equal(text.includes(value.toLowerCase()), false, value);
    });

    test('an LLM call has its stage, model, tokens, cost and duration, and not its request, its answer or its error', async () => {
      const { rows } = await readAll('llm-calls', { clientId: client });
      assert.equal(rows.length, 4);
      const first = rows[0]!;
      assert.deepEqual(
        [first['stage'], first['provider'], first['model'], first['status'], first['inputTokens'], first['outputTokens'], first['cost'], first['durationMs'], first['appVersion']],
        ['planner', 'anthropic', 'claude-test-1', 'ok', 1000, 200, 0.25, 4000, 'abc1234'],
      );
      assert.equal(first['startedAt'], '2020-03-05T08:00:00.000Z', 'the start is the end minus the duration');
      assert.deepEqual([first['clientId'], first['agentInstanceId'], first['accountantId']], [client, agent, accountant]);
      for (const key of ['request', 'response', 'error', 'sentBodies', 'rawUsage', 'cacheBlockMap', 'dedicatedKeyHint']) assert.equal(key in first, false, key);
      assert.equal(rows[2]!['status'], 'error');
      assert.equal(rows[2]!['startedAt'], null, 'no duration, no start');
    });
  });

  describe('the values the pages compute', () => {
    test('the reason of a backup model is a code of the list, or `other`', async () => {
      const { rows } = await readAll('llm-calls', mine());
      assert.deepEqual(rows.map((r) => r['fallbackReason']), [null, 'status_429', 'provider_held', 'other', 'timeout']);
      assert.deepEqual(rows.map((r) => r['fallbackFromModel']), [null, 'gpt-test-1', 'gpt-test-1', 'gpt-test-1', 'gpt-test-1']);
    });

    test('the calls of one planner run carry the same run id, so a script can add up the cost of a turn', async () => {
      const { rows } = await readAll('llm-calls', { clientId: client });
      const byRun = new Map<unknown, number>();
      for (const r of rows) byRun.set(r['planRunId'], (byRun.get(r['planRunId']) ?? 0) + (r['cost'] as number));
      assert.deepEqual([...byRun.values()].sort(), [0.5, 0.75]);
    });

    test('a client: the marks of a test client and a deleted client, the dates of his fields, and the completion time', async () => {
      const { rows } = await readAll('clients', mine());
      const by = new Map(rows.map((r) => [r['id'], r]));
      assert.equal(rows.length, 5);
      const row = by.get(client)!;
      assert.deepEqual(
        [row['agentInstanceId'], row['accountantId'], row['isTest'], row['goalStatus'], row['taxYear'], row['dueDate'], row['deletedAt']],
        [agent, accountant, false, 'complete', 2025, '2020-06-30', null],
      );
      assert.deepEqual(
        [row['createdAt'], row['questionnaireApprovedAt'], row['declinedAt'], row['overdueStoppedAt'], row['handoffNoticeSentAt']],
        ['2020-03-02T08:00:00.000Z', '2020-03-03T09:00:00.000Z', '2020-03-09T10:00:00.000Z', '2020-03-10T10:00:00.000Z', '2020-03-11T10:00:00.000Z'],
      );
      assert.equal(row['goalCompletedAt'], '2020-03-12T08:00:00.250Z', 'the latest completion step of a complete client');
      assert.equal(by.get(pendingClient)!['goalCompletedAt'], null, 'a client that is not complete has no completion time, whatever steps he has');
      assert.equal(by.get(completeNoStep)!['goalCompletedAt'], null, 'a client completed with no step has none');
      assert.deepEqual([by.get(pendingClient)!['taxYear'], by.get(pendingClient)!['dueDate'], by.get(pendingClient)!['declinedAt']], [null, null, null], 'a field that is not a year or a date is empty, never its text');
      assert.equal(by.get(testClient)!['isTest'], true);
      assert.equal(by.get(deletedClient)!['deletedAt'], '2020-03-20T08:00:00.000Z');
    });

    test('an agent: its kind and its settings as single values, and not its name', async () => {
      const { rows } = await readAll('agents', mine());
      assert.deepEqual(rows, [{ id: agent, accountantId: accountant, agentType: 'declaration_of_capital', enabled: true, taxYear: 2025, collectionWindowDays: rows[0]!['collectionWindowDays'], firstMessageApproval: rows[0]!['firstMessageApproval'], createdAt: '2020-03-01T08:00:00.000Z' }]);
      assert.equal(typeof rows[0]!['collectionWindowDays'], 'number');
    });

    test('a message: its direction, state and dates, a template and a withheld message as yes or no', async () => {
      const { rows } = await readAll('messages', { clientId: client });
      assert.equal(rows.length, 7);
      assert.deepEqual(
        rows.slice(0, 3).map((r) => [r['direction'], r['status'], r['isTemplate'], r['wasBlocked'], r['planTrigger'], r['discardReason'], r['sentAt'], r['discardedAt']]),
        [
          ['inbound', 'received', false, true, null, null, null, null],
          ['outbound', 'sent', true, false, 'client_message', null, '2020-03-04T08:00:05.000Z', null],
          ['outbound', 'draft', false, false, null, 'client_message', null, '2020-03-05T09:00:00.000Z'],
        ],
      );
      for (const r of rows) assert.deepEqual([r['clientId'], r['agentInstanceId'], r['accountantId'], r['channel']], [client, agent, accountant, 'whatsapp']);
    });

    test('a document: what closed it and its check as single values', async () => {
      const { rows } = await readAll('documents', { clientId: client });
      assert.deepEqual(rows.map((r) => r['id']), docs);
      assert.deepEqual(
        rows.map((r) => [r['status'], r['typeKey'], r['closedBy'], r['checkPassed'], r['checkAttempts'], r['checkStalled'], r['checkedAt']]),
        [
          ['approved', 'pension_annual', 'form', true, 2, false, '2020-03-08T12:00:00.000Z'],
          ['not_required', 'pension_annual', 'client_message', null, null, null, null],
          ['collected', 'pension_annual', 'other', false, null, true, null],
          ['pending', 'other', null, null, null, null, null],
        ],
      );
      assert.equal('name' in rows[0]!, false);
    });

    test('a document event: a step with a target gives one row, a step with a list gives one row per document', async () => {
      const { rows } = await readAll('document-events', { clientId: client });
      assert.deepEqual(
        rows.map((r) => [r['action'], r['occurredAt'], r['documentId']]),
        [
          ['document.collected', '2020-03-08T10:00:00.000Z', docs[0]],
          ['document.collected', '2020-03-08T10:00:00.000Z', docs[1]],
          ['document.collected', '2020-03-08T10:00:00.000Z', docs[2]],
          ['document.verified', '2020-03-08T12:00:00.000Z', docs[0]],
          ['document.verification_failed', '2020-03-08T13:00:00.000Z', docs[2]],
          ['document.status_changed', '2020-03-08T14:00:00.000Z', null],
        ],
        'only the document steps about a row of the list; a target that is not an id is empty',
      );
      assert.deepEqual(rows.slice(0, 3).map((r) => r['eventId']), [collectedStep, collectedStep, collectedStep]);
      for (const r of rows) assert.deepEqual([r['clientId'], r['agentInstanceId'], r['accountantId']], [client, agent, accountant], 'a step with no agent takes the agent of its client');
    });

    test('a file: where it came from, its pages when it was cut, its type as a code', async () => {
      const { rows } = await readAll('files', { clientId: client });
      assert.deepEqual(
        rows.map((r) => [r['source'], r['isSplitParent'], r['parentFileId'] !== null, r['pages'], r['contentType'], r['analysisStatus'], r['documentType']]),
        [
          ['client_upload', true, false, null, 'application/pdf', 'split', null],
          ['client_upload', false, true, 3, 'application/pdf', 'done', 'pension_annual'],
          ['website_download', false, false, null, 'other', 'not_needed', null],
          ['website_download', false, true, 5, 'application/pdf', 'done', 'other'],
          ['website_download', false, false, null, 'image/jpeg', 'pending', 'pension_annual'],
        ],
      );
      assert.deepEqual([rows[0]!['documentId'], rows[0]!['sizeBytes'], rows[4]!['analyzedAt']], [docs[0], 1234, null]);
      for (const key of ['filename', 'label', 'blobKey']) assert.equal(key in rows[0]!, false, key);
    });

    test('a website download: the failure is a code of the list, or `other`, never the stored text', async () => {
      const { rows } = await readAll('website-downloads', { clientId: client });
      assert.deepEqual(
        rows.map((r) => [r['status'], r['failureCode']]),
        [
          ['delivered', null],
          ['failed', 'no_documents'],
          ['failed', 'details_mismatch'],
          ['failed', 'otp_rejected'],
          ['failed', 'no_credentials'],
          ['expired', 'otp_timeout'],
          ['expired', 'session_lost'],
          ['expired', 'session_lost'],
          ['expired', 'session_lost'],
          ['failed', 'other'],
          ['failed', null],
        ],
      );
      assert.deepEqual([rows[0]!['provider'], rows[0]!['taxYear'], rows[0]!['otpAttempts'], rows[0]!['documentId'], rows[0]!['deliveredAt']], ['harel', 2025, 1, docs[0], '2020-03-10T08:05:00.000Z']);
      assert.deepEqual(rows[0]!['documentKeys'], ['pension_annual', 'other', 'other'], 'a text that is not a code becomes `other`');
    });
  });

  describe('the filters and the paging', () => {
    test('a reading two rows at a time gives every row exactly once, oldest first', async () => {
      for (const page of analysis.DATA_PAGES) {
        const whole = await readAll(page.name, { ...mine(), limit: '5000' });
        const paged = await readAll(page.name, { ...mine(), limit: '2' });
        assert.deepEqual(paged.rows, whole.rows, page.name);
        assert.equal(whole.replies, 1, page.name);
        if (whole.rows.length > 2) assert.ok(paged.replies >= Math.ceil(whole.rows.length / 2), `${page.name}: ${paged.replies} replies`);
        const times = whole.rows.map((r) => r[page.timeColumn] as string);
        assert.deepEqual(times, [...times].sort(), `${page.name}: oldest first`);
      }
      // Three messages share one moment and a fourth is one microsecond later: none is lost at the edge of a reply.
      const messages = await readAll('messages', { clientId: client, limit: '2' });
      assert.equal(new Set(messages.rows.map((r) => r['id'])).size, 7);
      // One step about three documents is cut by the edge of a reply, and continues at the right document.
      const events = await readAll('document-events', { clientId: client, limit: '2' });
      assert.deepEqual(events.rows.slice(0, 3).map((r) => r['documentId']), docs.slice(0, 3));
    });

    test('a reply is full up to the number asked, and the default is 1,000', async () => {
      const two = await read(full, 'messages', { ...mine(), limit: '2' });
      assert.equal(two.body!.rows!.length, 2);
      assert.equal(typeof two.body!.next, 'string');
      const eight = await read(full, 'messages', { ...mine(), limit: '8' });
      assert.deepEqual([eight.body!.rows!.length, typeof eight.body!.next], [8, 'string'], 'a full reply may be the last one: the next reply says so');
      const afterEight = await read(full, 'messages', { ...mine(), limit: '8', after: eight.body!.next! });
      assert.deepEqual([afterEight.body!.rows, afterEight.body!.next], [[], null]);
      const last = await read(full, 'messages', { ...mine(), limit: '9' });
      assert.deepEqual([last.body!.rows!.length, last.body!.next], [8, null], 'fewer rows than asked: nothing is left');
    });

    test('each filter returns only its rows', async () => {
      for (const page of analysis.DATA_PAGES) {
        const ofAccountant = await readAll(page.name, mine());
        assert.ok(ofAccountant.rows.every((r) => r['accountantId'] === accountant), `${page.name}: accountantId`);
        const ofAgent = await readAll(page.name, { agentInstanceId: agent });
        const agentColumn = page.name === 'agents' ? 'id' : 'agentInstanceId';
        assert.ok(ofAgent.rows.length > 0 && ofAgent.rows.every((r) => r[agentColumn] === agent), `${page.name}: agentInstanceId`);
        assert.deepEqual(ofAgent.rows, ofAccountant.rows, `${page.name}: the one agent of the accountant`);
        if (page.filters.clientId === null) continue;
        const clientColumn = page.name === 'clients' ? 'id' : 'clientId';
        const ofClient = await readAll(page.name, { clientId: client });
        assert.ok(ofClient.rows.length > 0 && ofClient.rows.every((r) => r[clientColumn] === client), `${page.name}: clientId`);
        const ofOther = await readAll(page.name, { clientId: otherClient });
        assert.ok(ofOther.rows.length > 0 && ofOther.rows.every((r) => r['accountantId'] === otherAccountant), `${page.name}: the other accountant`);
      }
    });

    test('the dates apply to the main date of the row: a day in `to` holds the whole day', async () => {
      const days = await readAll('messages', { ...mine(), from: '2020-03-04', to: '2020-03-05' });
      assert.deepEqual(days.rows.map((r) => r['createdAt']), ['2020-03-04T08:00:00.000Z', '2020-03-05T08:00:00.000Z']);
      const moments = await readAll('messages', { ...mine(), from: '2020-03-04T08:00:00Z', to: '2020-03-05T08:00:00Z' });
      assert.equal(moments.rows.length, 2, 'a moment in `to` is included');
      const before = await readAll('messages', { ...mine(), to: '2020-03-05T07:59:59Z', from: '2020-03-04T08:00:01+00:00' });
      assert.equal(before.rows.length, 0);
      const events = await readAll('document-events', { ...mine(), from: '2020-03-08T12:00:00Z', to: '2020-03-08T13:00:00Z' });
      assert.deepEqual(events.rows.map((r) => r['action']), ['document.verified', 'document.verification_failed']);
    });

    test('a request the server cannot read is refused with the name of the parameter, and returns no row', async () => {
      for (const [query, parameter] of [
        [{ from: 'last week' }, 'from'],
        [{ limit: '50000' }, 'limit'],
        [{ clientId: 'someone' }, 'clientId'],
        [{ stage: 'planner' }, 'stage'],
        [{ after: 'abc' }, 'after'],
      ] as const) {
        const answer = await read(full, 'llm-calls', query);
        assert.deepEqual([answer.status, answer.body!.code, answer.body!.parameter], [400, 'bad_parameter', parameter]);
        assert.equal(answer.body!.rows, undefined);
      }
      assert.match((await read(full, 'llm-calls', { limit: '50000' })).body!.error!, /5000/);
      const noFilter = await read(full, 'agents', { clientId: client });
      assert.deepEqual([noFilter.status, noFilter.body!.parameter], [400, 'clientId']);
    });
  });

  describe('the time limit', () => {
    test('a query that runs longer than the limit is stopped, and the pool is not touched by the limit', async () => {
      const started = Date.now();
      await assert.rejects(runner.runReadOnly('SELECT pg_sleep(3)', [], 150), runner.TooSlowError);
      assert.ok(Date.now() - started < 2500, 'stopped at the limit, not at the end of the query');
      // The limit was set for that transaction only: the next queries of the pool run with no limit.
      const limits = await Promise.all([1, 2, 3, 4].map(() => pool.query<{ statement_timeout: string }>('SHOW statement_timeout')));
      assert.deepEqual([...new Set(limits.map((r) => r.rows[0]!.statement_timeout))], ['0']);
      assert.equal(runner.TIME_LIMIT_MS, 20_000);
    });

    test('a stopped request answers 503 with the code `too_slow` and says to narrow the dates', async () => {
      const page = analysis.dataPage('llm-calls')!;
      // The reader of this handler is stopped by the time limit, as a heavy query of the page would be.
      const slow = handlers.adminReadAnalysisData('llm-calls', async (ofPage) => {
        await runner.runReadOnly('SELECT pg_sleep(3)', [], 100);
        return { page: ofPage.name, columns: [], rows: [], next: null };
      });
      const reply = await run([guards.requirePermission(page.permission), slow], { realUserId: full, userId: full, method: 'GET', path: '/admin/analysis-data/llm-calls', query: {} });
      assert.deepEqual([reply.status, reply.body!.code], [503, 'too_slow']);
      assert.match(reply.body!.error!, /narrower dates/);
      assert.equal(reply.body!.rows, undefined);
    });

    test('a data page cannot change anything: its query runs in a read-only transaction', async () => {
      await assert.rejects(runner.runReadOnly(`UPDATE clients SET notes = 'changed' WHERE id = $1`, [client]), /read-only transaction/);
      await assert.rejects(runner.runReadOnly(`DELETE FROM messages WHERE client_id = $1`, [client]), /read-only transaction/);
      const kept = await pool.query<{ notes: string; messages: string }>('SELECT notes, (SELECT count(*) FROM messages WHERE client_id = $1) AS messages FROM clients WHERE id = $1', [client]);
      assert.deepEqual([kept.rows[0]!.notes, kept.rows[0]!.messages], [marker('Notes'), '7']);
    });
  });

  describe('who may read', () => {
    test('a limited admin with one data row reads its pages and is refused the others', async () => {
      const calls = await read(usageOnly, 'llm-calls', { clientId: client });
      assert.equal(calls.status, 200);
      assert.equal(calls.body!.rows!.length, 4);
      for (const name of ['agents', 'clients', 'messages', 'documents', 'document-events', 'files', 'website-downloads']) {
        const refused = await read(usageOnly, name, name === 'agents' ? {} : { clientId: client });
        assert.deepEqual([refused.status, refused.body], [403, { error: 'You have no permission for this action.', code: 'no_permission' }], name);
      }
    });

    test('a full admin reads every data page with no row of his own', async () => {
      for (const page of analysis.DATA_PAGES) assert.equal((await read(full, page.name, { limit: '1' })).status, 200, page.name);
    });

    test('the list holds only the pages a person may read, with the columns of their replies', async () => {
      const ofTwo = await list(usageAndDownloads);
      assert.equal(ofTwo.status, 200);
      assert.deepEqual(ofTwo.body!.pages!.map((p) => p.name), ['llm-calls', 'website-downloads']);
      for (const described of ofTwo.body!.pages!) {
        const reply = await read(usageAndDownloads, described.name, { limit: '1' });
        assert.deepEqual(described.columns.map((c) => c.name), reply.body!.columns, described.name);
      }
      assert.deepEqual((await list(usageOnly)).body!.pages!.map((p) => p.name), ['llm-calls']);
      assert.deepEqual((await list(full)).body!.pages!.map((p) => p.name), analysis.DATA_PAGES.map((p) => p.name));
    });

    test('a limited admin with a screen row and no data row gets an empty list, and no data page', async () => {
      const answer = await list(screenOnly);
      assert.deepEqual([answer.status, answer.body!.pages], [200, []]);
      assert.equal((await read(screenOnly, 'llm-calls')).status, 403);
    });

    test('a person with no admin access is refused the list and every data page', async () => {
      for (const id of [plain, accountant]) {
        const answer = await list(id);
        assert.deepEqual([answer.status, answer.body!.pages], [403, undefined]);
        for (const page of analysis.DATA_PAGES) {
          const refused = await read(id, page.name);
          assert.deepEqual([refused.status, refused.body!.rows], [403, undefined], page.name);
        }
      }
    });

    test('a person who loses the row is refused on his next request', async () => {
      const temp = await person('ad-temp');
      await grant(temp, ['data.downloads']);
      assert.equal((await read(temp, 'website-downloads', { clientId: client })).status, 200);
      await grant(temp, ['screen.usage']);
      assert.equal((await read(temp, 'website-downloads', { clientId: client })).status, 403);
    });
  });
});
