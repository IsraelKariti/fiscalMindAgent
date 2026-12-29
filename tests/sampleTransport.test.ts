import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleReply, type Fixture } from '../web/src/sample/sampleTransport.js';
import { api, ApiError, configureSampleApi } from '../web/src/api.js';

// openspec `visual-permissions`, design decision 4: the sample of the app
// answers a GET from fictional data and sends nothing to the server.

const FIXTURES: Fixture[] = [
  { path: '/admin/accountants', answer: { accountants: [{ id: 'a1' }] } },
  { path: '/admin/accountants/:userId/agents', reply: ({ params }) => (params.userId === 'a1' ? { agents: [], owner: params.userId } : undefined) },
  { path: '/admin/people', reply: ({ query }) => ({ kind: query.get('kind') }) },
];

test('a GET with a fixture returns its fictional answer', () => {
  assert.deepEqual(sampleReply(FIXTURES, '/admin/accountants'), { status: 200, data: { accountants: [{ id: 'a1' }] } });
});

test('a path part that changes is given to the fixture', () => {
  assert.deepEqual(sampleReply(FIXTURES, '/admin/accountants/a1/agents'), { status: 200, data: { agents: [], owner: 'a1' } });
});

test('the query of the request is given to the fixture', () => {
  assert.deepEqual(sampleReply(FIXTURES, '/admin/people?kind=limited'), { status: 200, data: { kind: 'limited' } });
});

test('a GET with no fixture is 404', () => {
  assert.deepEqual(sampleReply(FIXTURES, '/admin/unknown'), { status: 404 });
  // A longer or a shorter path is another path.
  assert.deepEqual(sampleReply(FIXTURES, '/admin/accountants/a1'), { status: 404 });
});

test('a fixture that knows no such thing is 404', () => {
  assert.deepEqual(sampleReply(FIXTURES, '/admin/accountants/zz/agents'), { status: 404 });
});

test('every method but GET is refused', () => {
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'post']) assert.deepEqual(sampleReply(FIXTURES, '/admin/accountants', method), { status: 405 });
});

test('each reply is a copy: a screen that changes its data does not change the fixture', () => {
  const first = sampleReply(FIXTURES, '/admin/accountants');
  assert.equal(first.status, 200);
  if (first.status === 200) (first.data as { accountants: unknown[] }).accountants.push('x');
  assert.deepEqual(sampleReply(FIXTURES, '/admin/accountants'), { status: 200, data: { accountants: [{ id: 'a1' }] } });
});

test('in sample mode the api sends no request: a GET is answered, an unknown GET and a change are refused', async () => {
  const realFetch = globalThis.fetch;
  let sent = 0;
  globalThis.fetch = (async () => {
    sent += 1;
    return new Response('{}');
  }) as typeof fetch;
  try {
    configureSampleApi((path, method) => sampleReply(FIXTURES, path, method));

    assert.deepEqual(await api.adminListAccountants(), { accountants: [{ id: 'a1' }] });

    await assert.rejects(api.adminListWhitelist(), (err) => err instanceof ApiError && err.status === 404);
    // A change: a POST, a DELETE, and a picture upload (a PUT that does not go through the JSON path).
    await assert.rejects(api.adminAddToWhitelist('new@example.com'), (err) => err instanceof ApiError && err.status === 405);
    await assert.rejects(api.adminDeleteAccountant('a1'), (err) => err instanceof ApiError && err.status === 405);
    await assert.rejects(api.adminUploadAppLogo(new Blob(['x']) as File), (err) => err instanceof ApiError && err.status === 405);

    assert.equal(sent, 0);
    // An address built for an image or a file leads nowhere.
    assert.ok(api.adminStepFileViewUrl('s1').startsWith('about:blank#'));
  } finally {
    globalThis.fetch = realFetch;
  }
});
