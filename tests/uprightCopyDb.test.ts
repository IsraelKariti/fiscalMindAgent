/**
 * The row of a file whose pages were turned upright, against a real database
 * (openspec `upright-scanned-pages`): the upright copy becomes the file the
 * row points to, the received file is kept, and a file is turned at most once.
 * Runs only through `npm run test:db`; it creates one throwaway accountant and
 * deletes it at the end.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

const enabled = process.env['DB_TESTS'] === '1' || process.env['npm_lifecycle_event'] === 'test:db';

describe('the upright copy of a file (DB)', { skip: enabled ? false : 'run with `npm run test:db` against the local database' }, () => {
  let pool: typeof import('../src/db/pool.js')['pool'];
  let clientFiles: typeof import('../src/db/queries/clientFiles.js');
  let disconnectRedis: () => void = () => {};
  const stamp = Date.now();
  let userId = '';
  let clientId = '';

  const RECEIVED = `clients/test/${stamp}/scan.pdf`;
  const UPRIGHT = `${RECEIVED}.upright.pdf`;

  before(async () => {
    ({ pool } = await import('../src/db/pool.js'));
    clientFiles = await import('../src/db/queries/clientFiles.js');
    const clients = await import('../src/db/queries/clients.js');
    const agentInstances = await import('../src/db/queries/agentInstances.js');
    const { redisConnection } = await import('../src/queue/connection.js');
    disconnectRedis = () => redisConnection.disconnect();

    const { rows } = await pool.query<{ id: string }>('INSERT INTO users (email, name) VALUES ($1, $2) RETURNING id', [`upright-copy-${stamp}@test.invalid`, 'upright copy']);
    userId = rows[0]!.id;
    const instance = await agentInstances.enableInstance(userId, 'declaration_of_capital');
    clientId = (await clients.insert({ userId, agentInstanceId: instance.id, name: 'לקוח בדיקה', emailAddress: `upright-${stamp}@test.invalid`, agentFields: { tax_year: 2025, id_number: '18' }, paused: true })).id;
  });

  after(async () => {
    if (userId) await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    disconnectRedis();
    await pool.end();
  });

  test('a new file has no original: it was not turned', async () => {
    const file = await clientFiles.insertIfNew({
      clientId,
      messageId: null,
      providerAttachmentId: `upright-test-${stamp}`,
      blobKey: RECEIVED,
      filename: 'scan.pdf',
      contentType: 'application/pdf',
      sizeBytes: 1000,
      sha256: 'received-hash',
    });
    assert.ok(file);
    assert.equal(file.original_blob_key, null);
    assert.equal(file.blob_key, RECEIVED);
  });

  test('the turn: the row points to the upright copy and keeps where the received file is', async () => {
    const file = (await clientFiles.listForClient(clientId))[0]!;
    assert.equal(await clientFiles.setUprightCopy(file.id, { blobKey: UPRIGHT, sizeBytes: 1200, sha256: 'upright-hash' }), true);
    const row = (await clientFiles.getById(file.id))!;
    assert.deepEqual([row.blob_key, row.original_blob_key, row.size_bytes, row.sha256], [UPRIGHT, RECEIVED, '1200', 'upright-hash']);
    // Nothing else of the row moved.
    assert.deepEqual([row.filename, row.content_type, row.analysis_status, row.parent_file_id], ['scan.pdf', 'application/pdf', 'pending', null]);
  });

  test('a second turn changes nothing: a file is turned at most once', async () => {
    const file = (await clientFiles.listForClient(clientId))[0]!;
    assert.equal(await clientFiles.setUprightCopy(file.id, { blobKey: `${UPRIGHT}.again`, sizeBytes: 9, sha256: 'second-hash' }), false);
    const row = (await clientFiles.getById(file.id))!;
    assert.deepEqual([row.blob_key, row.original_blob_key, row.size_bytes, row.sha256], [UPRIGHT, RECEIVED, '1200', 'upright-hash']);
  });

  test('a file that does not exist changes no row', async () => {
    assert.equal(await clientFiles.setUprightCopy('00000000-0000-4000-8000-000000000000', { blobKey: 'x', sizeBytes: 1, sha256: 'x' }), false);
  });
});
