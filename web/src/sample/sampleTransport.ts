// How the sample of the app answers its requests (openspec `visual-permissions`,
// design decision 4), with no browser or React import, so a unit test can load
// it (tests/sampleTransport.test.ts). The sample never touches the network: a
// GET is answered from a table of fictional answers, and every other method is
// refused before it is sent.

/** What a fixture gets: the `:name` parts of its path and the query of the request. */
export interface FixtureRequest {
  params: Record<string, string>;
  query: URLSearchParams;
}

/**
 * One fictional answer. `path` is the path of the request under `/api`, with a
 * `:name` for every part that changes (`/admin/accountants/:userId/agents`). It
 * holds the `answer` itself, or `reply` when the answer depends on the
 * request; a `reply` that returns `undefined` means "no such thing" (404).
 */
export type Fixture = { path: string; answer: object } | { path: string; reply: (request: FixtureRequest) => unknown };

export type SampleReply = { status: 200; data: unknown } | { status: 404 } | { status: 405 };

function matchPath(pattern: string, path: string): Record<string, string> | null {
  const want = pattern.split('/');
  const got = path.split('/');
  if (want.length !== got.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < want.length; i += 1) {
    const part = want[i]!;
    const value = got[i]!;
    if (part.startsWith(':')) {
      if (value === '') return null;
      params[part.slice(1)] = decodeURIComponent(value);
    } else if (part !== value) return null;
  }
  return params;
}

/**
 * The reply of the sample to one request. The first fixture whose path fits
 * answers; a GET with no fixture is 404; any other method is 405. Each reply
 * is a copy of its own, so a screen that changes its data does not change the
 * fixture.
 */
export function sampleReply(fixtures: readonly Fixture[], path: string, method = 'GET'): SampleReply {
  if (method.toUpperCase() !== 'GET') return { status: 405 };
  const [pathname = '', search = ''] = path.split('?');
  for (const fixture of fixtures) {
    const params = matchPath(fixture.path, pathname);
    if (!params) continue;
    const data = 'reply' in fixture ? fixture.reply({ params, query: new URLSearchParams(search) }) : fixture.answer;
    if (data === undefined) return { status: 404 };
    return { status: 200, data: structuredClone(data) };
  }
  return { status: 404 };
}
