import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

/**
 * The browser runner's OWN environment. It deliberately does NOT import
 * src/config/env.ts: this process renders hostile external web content, so it
 * must never parse — or have sitting in process.env for Chrome's subprocesses
 * to inherit — the platform's secrets (DATABASE_URL, SECRET_ENC_KEY, API keys).
 *
 * The root .env is read WITHOUT mutating process.env (dev convenience); real
 * process.env wins (prod, where the container is given only these vars).
 */
const fileEnv: Record<string, string> = {};
loadDotenv({ processEnv: fileEnv, quiet: true });

const RunnerEnvSchema = z.object({
  // Port the runner's HTTP API listens on.
  BROWSER_RUNNER_PORT: z.coerce.number().int().positive().default(4100),
  // Shared bearer token the worker authenticates with. The only credential this
  // process holds — it grants nothing beyond driving this runner. Optional here
  // so scripts can import launch/providers directly (documentFetchSmoke); the HTTP
  // server refuses to start without it.
  BROWSER_RUNNER_TOKEN: z.string().min(16).optional(),
  // Worker-side OTP-wait TTL; the runner closes orphaned browsers a grace
  // period after this as a backstop (the worker's timer is the primary one).
  DOCUMENT_FETCH_SESSION_TTL_MS: z.coerce.number().int().positive().default(600_000),
  // When set, providers save step screenshots here (dev only).
  DOCUMENT_FETCH_DEBUG_DIR: z.string().min(1).optional(),
});

// DOCUMENT_FETCH_* was TAX_FETCH_* until 2026-11-25: the old name still counts
// (same rule as src/config/env.ts, kept inline so the runner imports nothing of the platform).
const pick = (source: Record<string, string | undefined>): Record<string, string> =>
  Object.fromEntries(
    Object.keys(RunnerEnvSchema.shape)
      .map((key) => [key, source[key] ?? source[key.replace(/^DOCUMENT_FETCH_/, 'TAX_FETCH_')]])
      .filter((entry): entry is [string, string] => entry[1] !== undefined),
  );

const PROXY_VAR_PREFIX = 'DOCUMENT_FETCH_PROXY_';

/**
 * Per-provider egress proxies (openspec `fetch-egress-proxy`): every
 * `DOCUMENT_FETCH_PROXY_<PROVIDER>` key, provider id lower-cased, raw value.
 * Not parsed at boot — a malformed value only fails that provider's sessions
 * (proxyFor), never the runner as a whole. The shared `DOCUMENT_FETCH_PROXY`
 * has no trailing underscore, so it is never collected here as a provider.
 */
const collectProxies = (source: Record<string, string | undefined>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(source)
      .filter((entry): entry is [string, string] => entry[0].startsWith(PROXY_VAR_PREFIX) && typeof entry[1] === 'string' && entry[1] !== '')
      .map(([key, value]) => [key.slice(PROXY_VAR_PREFIX.length).toLowerCase(), value]),
  );

/** The variable of the proxy every provider can use (openspec `admin-fetch-proxy-toggle`). */
export const SHARED_PROXY_VAR = 'DOCUMENT_FETCH_PROXY';

/** The shared proxy's raw value, or undefined when unset or empty. */
const sharedProxyOf = (source: Record<string, string | undefined>): string | undefined => {
  const value = source[SHARED_PROXY_VAR];
  return typeof value === 'string' && value !== '' ? value : undefined;
};

export const runnerEnv = {
  ...RunnerEnvSchema.parse({ ...pick(fileEnv), ...pick(process.env) }),
  proxies: { ...collectProxies(fileEnv), ...collectProxies(process.env) },
  sharedProxy: sharedProxyOf(process.env) ?? sharedProxyOf(fileEnv),
};

/** The raw proxy values a provider's proxy is resolved from: its own variable, then the shared one. */
export interface ProxySources {
  proxies: Record<string, string>;
  sharedProxy?: string | undefined;
}

/** The name of the variable that configures a provider's proxy. */
export function proxyVarName(providerId: string): string {
  return `${PROXY_VAR_PREFIX}${providerId.toUpperCase()}`;
}

/** A provider's proxy as Chrome needs it, plus the host:port for logs (credentials never go to logs). */
export interface ProxySetting {
  server: string;
  username: string;
  password: string;
  host: string;
}

/**
 * Parses one proxy URL (`http://user:password@host:port`). Pure; exported for
 * the test. Throws an error that names the variable and never quotes the value.
 */
export function parseProxySetting(providerId: string, raw: string | undefined): ProxySetting | null {
  return parseProxyValue(proxyVarName(providerId), raw);
}

/** Parses the proxy URL held by the variable `name`. Pure; the error names that variable only. */
function parseProxyValue(name: string, raw: string | undefined): ProxySetting | null {
  if (raw === undefined || raw === '') return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`${name} is not a proxy URL`);
  }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) throw new Error(`${name} is not a proxy URL`);
  const host = url.port ? `${url.hostname}:${url.port}` : url.hostname;
  return {
    server: `${url.protocol}//${host}`,
    username: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    host,
  };
}

/** Whether the provider has a proxy variable of its own (the shared one does not count). Pure over `sources`. */
export function hasOwnProxy(providerId: string, sources: ProxySources = runnerEnv): boolean {
  const own = sources.proxies[providerId.toLowerCase()];
  return own !== undefined && own !== '';
}

/**
 * The proxy available to a provider (openspec `admin-fetch-proxy-toggle`): its
 * own variable when set, otherwise the shared `DOCUMENT_FETCH_PROXY`, otherwise
 * null. A malformed value throws an error naming the variable that held it.
 * Pure over `sources`; the default is the runner's environment.
 */
export function proxyFor(providerId: string, sources: ProxySources = runnerEnv): ProxySetting | null {
  if (hasOwnProxy(providerId, sources)) return parseProxySetting(providerId, sources.proxies[providerId.toLowerCase()]);
  return parseProxyValue(SHARED_PROXY_VAR, sources.sharedProxy);
}
