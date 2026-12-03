import 'dotenv/config';
import { z } from 'zod';

const EnvSchema = z.object({
  // 'production' in the deployed containers (set in the Dockerfiles) — gates
  // prod-only hard requirements like DASHBOARD_SESSION_SECRET.
  NODE_ENV: z.string().optional(),
  // Deployment name ('sandbox' on the sandbox stack, unset locally and in
  // prod). Surfaced via /api/me so the GUI can show a not-production banner;
  // scripts/seedSandbox.ts also requires it as a refuse-to-run-in-prod latch.
  ENV_NAME: z.string().min(1).optional(),
  // Sandbox fence for outbound messages. Empty (the default everywhere except
  // sandbox) = unrestricted. When set — comma-separated email addresses and
  // phone numbers — any email/WhatsApp send to a recipient NOT on the list is
  // dropped and logged, and the calling flow proceeds as if the message went
  // out, so whole pipelines stay testable against synthetic clients (see
  // src/util/outboundGuard.ts).
  OUTBOUND_ALLOWLIST: z
    .string()
    .default('')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  GEMINI_API_KEY: z.string().min(1),
  GEMINI_MODEL: z.string().min(1).default('gemini-2.5-flash'),
  // OpenAI API key — powers the GPT options in the admin model picker. Optional:
  // while unset those options are hidden and every LLM call stays on Gemini.
  OPENAI_API_KEY: z.string().min(1).optional(),
  // Anthropic API key — powers the Claude options in the admin model picker.
  // Optional: while unset those options are hidden, like OPENAI_API_KEY.
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  ACCOUNTANT_TIMEZONE: z.string().min(1).default('America/New_York'),
  PORT: z.coerce.number().int().positive().default(3000),
  /** When set, the worker serves 200 on /healthz here (App Service pings the container port). */
  WORKER_HEALTH_PORT: z.coerce.number().int().positive().optional(),
  // Public base URL of the dashboard/web process (no trailing slash) — used to
  // build OAuth redirect URIs. http://localhost:3000 locally, the real
  // https://app.<domain> in production.
  APP_BASE_URL: z
    .string()
    .url()
    .transform((u) => u.replace(/\/$/, ''))
    .default('http://localhost:3000'),
  // Reserved ngrok domain of this clone's dev tunnel (scripts/devNgrok.mjs).
  // Also the public https base for WhatsApp sender pictures when APP_BASE_URL
  // is plain http (src/storage/logos.ts publicPictureBase).
  NGROK_DOMAIN: z.string().min(1).optional(),
  // Web-application OAuth client (Google Cloud Console) for dashboard sign-in.
  // Optional so the worker/CLI can run without them; the auth endpoints return
  // 503 until both are set.
  GOOGLE_OAUTH_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().min(1).optional(),
  // Google Picker (client-import sources: pick Google Sheets).
  // Browser API key from the same Google Cloud project as the OAuth client;
  // the Picker endpoints return 503 until it is set.
  GOOGLE_PICKER_API_KEY: z.string().min(1).optional(),
  // The Google Cloud project *number* — ties the Picker to the OAuth client so
  // drive.file grants cover picked files. Optional but recommended.
  GOOGLE_APP_ID: z.string().min(1).optional(),
  // Signs the dashboard session cookie. REQUIRED in production (the web
  // process refuses to start without it — see src/api/auth.ts); in dev a
  // random per-process secret is used and sessions reset on every restart.
  DASHBOARD_SESSION_SECRET: z.string().min(16).optional(),
  // Idle timeout of an admin's "view as accountant" session: user activity
  // extends it, and it ends after this long without any (background refreshes
  // don't count — see src/api/auth.ts). Lower it to bound a stolen admin cookie.
  IMPERSONATION_IDLE_MINUTES: z.coerce.number().int().positive().default(1440),
  // One planner run per client turn (openspec `inbound-turn`): the planner
  // waits this long after the client's last inbound webhook, so the text and
  // every file of one turn are all in before the reply is written.
  INBOUND_QUIET_SECONDS: z.coerce.number().int().positive().default(15),
  // Upper bound of that wait, counted from the first inbound of the turn: past
  // it the planner runs with whatever is finished (a hung file can't block a reply).
  INBOUND_MAX_WAIT_SECONDS: z.coerce.number().int().positive().default(300),
  // After the agent's own message is delivered, the planner run that drafts the
  // next follow-up waits this long (openspec `after-send-plan-delay`): a reply
  // inside the wait merges into the normal inbound turn, so only one run
  // happens. 0 = plan at once.
  AFTER_SEND_PLAN_DELAY_SECONDS: z.coerce.number().int().nonnegative().default(3600),
  // Provider outage hold (openspec `llm-provider-outage`): while a model
  // provider is held (no credits, bad key, quota, outage, the spend cap) the
  // worker probes it this often and the held turns re-check at the same pace.
  LLM_OUTAGE_PROBE_SECONDS: z.coerce.number().int().positive().default(300),
  // A hold older than this gets each waiting client one fixed WhatsApp line
  // ("short delay on our side"), once per hold. 0 = never.
  LLM_OUTAGE_ACK_AFTER_SECONDS: z.coerce.number().int().nonnegative().default(600),
  // Encrypts secrets at rest in Postgres (client tax-portal credentials,
  // Google/monday OAuth tokens) — AES-256-GCM via src/crypto/secretBox.ts.
  // 32 bytes base64 (`openssl rand -base64 32`). Required: without it the app
  // would silently write plaintext secrets again. Losing it makes the stored
  // credentials unrecoverable (clients/accountants must re-connect).
  SECRET_ENC_KEY: z.string().min(40),
  // Comma-separated emails. NOT an authorization list: admin access lives in
  // users.is_admin (migration 033) and is managed from the admin panel. This
  // var only (a) seeds the first admins while the DB has none, (b) is the
  // alert-recipient fallback before that seed runs, (c) supplies the public
  // contact address shown to accountants.
  ADMIN_EMAILS: z
    .string()
    .default('')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    ),
  // Recipient of admin review alerts (048): "a message awaits your approval"
  // emails for review-mode agent instances. Unset = alerts are skipped (the
  // review hold itself never depends on it).
  ADMIN_ALERT_EMAIL: z.string().email().optional(),
  // Resend (resend.com): sends agent mail and delivers inbound mail for
  // AGENT_EMAIL_DOMAIN to /webhooks/resend.
  RESEND_API_KEY: z.string().min(1),
  // Signing secret of the Resend webhook endpoint (Svix). Optional so the
  // worker/CLI can run without it; the webhook route returns 503 until set.
  RESEND_WEBHOOK_SECRET: z.string().min(1).optional(),
  // Domain agent mailboxes are allocated on: <local-part>@AGENT_EMAIL_DOMAIN.
  // A subdomain of the root domain: the root's MX records belong to Google
  // Workspace (admin@ and other human mail), so Resend receiving must live on
  // a subdomain with its own MX. Must match migration 029's stored addresses.
  AGENT_EMAIL_DOMAIN: z.string().min(1).default('agents.fiscalmind.app'),
  // Twilio (twilio.com): sends/receives WhatsApp messages for the per-accountant
  // sender numbers (wa_senders). All optional — WhatsApp features return 503 /
  // stay disabled until set.
  TWILIO_ACCOUNT_SID: z.string().min(1).optional(),
  TWILIO_AUTH_TOKEN: z.string().min(1).optional(),
  // Exact public URL Twilio posts inbound messages to — signature validation
  // covers the full URL, so this must match what's configured on the sender
  // (in dev: https://<NGROK_DOMAIN>/webhooks/twilio).
  TWILIO_WEBHOOK_URL: z.string().url().optional(),
  // WhatsApp Business Account all the platform's senders live under (Twilio
  // console -> Messaging -> WhatsApp senders). Only needed for the admin
  // panel's "buy number" auto-provisioning; assigning manually registered
  // numbers works without it.
  TWILIO_WABA_ID: z.string().min(1).optional(),
  // Country the "buy number" flow purchases from (ISO 3166-1 alpha-2). Israel
  // by default — clients are Israeli and should see a +972 sender. Twilio's
  // Israeli inventory is mobile numbers (~$15/month); US local numbers are
  // ~$1/month, so a sandbox may set US.
  TWILIO_NUMBER_COUNTRY: z
    .string()
    .regex(/^[A-Z]{2}$/, 'TWILIO_NUMBER_COUNTRY must be a two-letter ISO country code, e.g. IL')
    .default('IL'),
  // Display name auto-provisioned senders register with on WhatsApp — must
  // follow Meta's display-name guidelines and match the WABA's business.
  TWILIO_WA_SENDER_NAME: z.string().min(1).default('FiscalMind'),
  // The sender profile picture is not configured here: admins upload the app
  // logo and per-agent icons in the admin panel (src/storage/logos.ts), with
  // web/public/petal-seal.png as the built-in default under APP_BASE_URL.
  // Meta app + Embedded Signup configuration id (Meta developer console ->
  // your app -> WhatsApp -> Embedded Signup). Powers the "connect your own
  // WABA" popup in Settings -> Integrations; without them the card still
  // offers manual WABA-id entry.
  META_APP_ID: z.string().min(1).optional(),
  META_ES_CONFIG_ID: z.string().min(1).optional(),
  // monday.com app (Developer Center -> your app -> Basic Information): the
  // Client Secret that signs the custom-object iframe's sessionToken JWTs. Optional —
  // the /api/monday endpoints return 503 until it is set.
  MONDAY_CLIENT_SECRET: z.string().min(1).optional(),
  // Client ID of the same monday app — needed (with the secret) only for the
  // OAuth connect flow that stores a server-side monday API token per
  // accountant (client-import sources, kickoff webhook, board status sync).
  // Optional — the connect endpoints
  // return 503 until both are set.
  MONDAY_CLIENT_ID: z.string().min(1).optional(),
  // Azure Blob Storage holding client document files. The default is the
  // well-known Azurite dev connection (docker-compose `azurite` service);
  // production sets the real storage-account connection string.
  AZURE_STORAGE_CONNECTION_STRING: z.string().min(1).default('UseDevelopmentStorage=true'),
  AZURE_STORAGE_CONTAINER: z.string().min(1).default('client-documents'),
  // Signs the short-lived public media URLs Twilio fetches when the agent sends
  // a document over WhatsApp (the blob container is private). Optional — media
  // sending throws a clear error until it is set.
  MEDIA_SIGNING_SECRET: z.string().min(16).optional(),
  // Tax-authority document fetch (browser automation). When true, the mock
  // provider is used instead of driving a real browser — every real login sends
  // an OTP email to a real citizen, so iterate on the mock. Default false.
  DOCUMENT_FETCH_MOCK: z.coerce.boolean().default(false),
  // How long a live browser session waits for the client's OTP before it is
  // closed and the fetch is marked expired (ms). Default 10 minutes.
  DOCUMENT_FETCH_SESSION_TTL_MS: z.coerce.number().int().positive().default(600_000),
  // Browser-runner sidecar (src/browserRunner.ts): the worker never drives
  // Chrome itself — real fetches go over HTTP to this separate process, which
  // holds no platform secrets, so a browser compromise can't reach them.
  // (DOCUMENT_FETCH_DEBUG_DIR is read by the runner, not here.)
  BROWSER_RUNNER_URL: z
    .string()
    .url()
    .transform((u) => u.replace(/\/$/, ''))
    .default('http://localhost:4100'),
  // Shared bearer token for the runner's API. Optional — real (non-mock)
  // fetches fail with a clear error until it is set; the mock needs neither.
  BROWSER_RUNNER_TOKEN: z.string().min(16).optional(),
  // Where real fetches run. 'static': one long-lived runner at
  // BROWSER_RUNNER_URL (local dev). 'aci': a throwaway Azure Container
  // Instance per session in the Israel Central egress subnet — the tax
  // authority drops non-Israeli source IPs, so browsers must exit through the
  // verified NAT IP there (aciSessionPool.ts).
  DOCUMENT_FETCH_RUNNER_MODE: z.enum(['static', 'aci']).default('static'),
  // aci mode only; all validated together on first use (aciSessionPool.ts).
  DOCUMENT_FETCH_ACI_SUBSCRIPTION_ID: z.string().optional(),
  DOCUMENT_FETCH_ACI_RESOURCE_GROUP: z.string().optional(),
  DOCUMENT_FETCH_ACI_SUBNET_ID: z.string().optional(),
  DOCUMENT_FETCH_ACI_IMAGE: z.string().optional(),
  DOCUMENT_FETCH_ACI_ACR_IDENTITY_ID: z.string().optional(),
  DOCUMENT_FETCH_ACI_LOCATION: z.string().default('israelcentral'),
  // Cap on fetches in flight. Unset: 3 in static mode (real Chromes on one
  // small runner), 100 in aci mode (each session is its own container; the
  // effective bound is the ACI container-group quota).
  DOCUMENT_FETCH_MAX_LIVE_SESSIONS: z.coerce.number().int().positive().optional(),
  // How long fetch step evidence (debug/documentfetch/ blobs: every step's
  // screenshot, HTML, snapshot and record, of successful and failed sessions
  // alike) is kept before the daily cleanup job deletes it. Default 14 days.
  DOCUMENT_FETCH_DEBUG_RETENTION_DAYS: z.coerce.number().int().positive().default(14),
});

/**
 * The DOCUMENT_FETCH_* variables were called TAX_FETCH_* until 2026-11-25. An
 * environment that still sets the old name is read under the new one, so a
 * deploy never depends on the app settings being renamed first.
 */
export function withRenamedFetchVars(source: Record<string, string | undefined>): Record<string, string | undefined> {
  const out = { ...source };
  for (const [key, value] of Object.entries(source)) {
    if (!key.startsWith('TAX_FETCH_')) continue;
    const renamed = `DOCUMENT_FETCH_${key.slice('TAX_FETCH_'.length)}`;
    if (out[renamed] === undefined) out[renamed] = value;
  }
  return out;
}

export const env = EnvSchema.parse(withRenamedFetchVars(process.env));

const DOCUMENT_FETCH_PROXY_PREFIX = 'DOCUMENT_FETCH_PROXY_';
/** The proxy every fetch provider can use (openspec `admin-fetch-proxy-toggle`). */
const DOCUMENT_FETCH_SHARED_PROXY_VAR = 'DOCUMENT_FETCH_PROXY';

const isSetValue = (value: string | undefined): value is string => typeof value === 'string' && value !== '';

/**
 * Egress proxies for website fetches (openspec `fetch-egress-proxy`): the
 * shared `DOCUMENT_FETCH_PROXY` and every `DOCUMENT_FETCH_PROXY_<PROVIDER>`
 * pair as set, values opaque. The worker only forwards them to the session
 * container — the runner is what parses and uses them — so they are never
 * logged here. Pure over the given source; the default is the process
 * environment.
 */
export function documentFetchProxyEnv(source: Record<string, string | undefined> = process.env): Record<string, string> {
  return Object.fromEntries(
    Object.entries(source).filter(
      (entry): entry is [string, string] =>
        (entry[0] === DOCUMENT_FETCH_SHARED_PROXY_VAR || entry[0].startsWith(DOCUMENT_FETCH_PROXY_PREFIX)) && isSetValue(entry[1]),
    ),
  );
}

/** The provider ids that have an egress proxy of their own (lower-cased), for logs — never the values. The shared proxy is not a provider. */
export function documentFetchProxiedProviders(source: Record<string, string | undefined> = process.env): string[] {
  return Object.keys(documentFetchProxyEnv(source))
    .filter((key) => key.startsWith(DOCUMENT_FETCH_PROXY_PREFIX))
    .map((key) => key.slice(DOCUMENT_FETCH_PROXY_PREFIX.length).toLowerCase())
    .sort();
}

/** Whether the shared proxy variable is set, for logs — never the value. */
export function documentFetchSharedProxySet(source: Record<string, string | undefined> = process.env): boolean {
  return isSetValue(source[DOCUMENT_FETCH_SHARED_PROXY_VAR]);
}

/** Whether the provider has a proxy variable of its own (the shared one does not count). */
export function documentFetchHasOwnProxy(providerId: string, source: Record<string, string | undefined> = process.env): boolean {
  return documentFetchProxiedProviders(source).includes(providerId.toLowerCase());
}

/**
 * What the dashboard may know about the proxies (openspec
 * `admin-fetch-proxy-toggle`): host and port only, never a user name or a
 * password. `null` = the variable is set but is not a proxy URL.
 */
export interface DocumentFetchProxyHosts {
  /** The shared proxy's host:port; null when unset or malformed (see sharedSet). */
  shared: string | null;
  sharedSet: boolean;
  /** Provider id (lower-cased) → its own proxy's host:port, or null when malformed. */
  providers: Record<string, string | null>;
}

/** host:port of a proxy URL, or null when the value is not one. Never returns credentials. */
function proxyHostOf(value: string): string | null {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) return null;
    return url.port ? `${url.hostname}:${url.port}` : url.hostname;
  } catch {
    return null;
  }
}

/** The proxy hosts of the given environment. Pure; the default is the process environment. */
export function documentFetchProxyHosts(source: Record<string, string | undefined> = process.env): DocumentFetchProxyHosts {
  const all = documentFetchProxyEnv(source);
  const shared = all[DOCUMENT_FETCH_SHARED_PROXY_VAR];
  return {
    shared: shared === undefined ? null : proxyHostOf(shared),
    sharedSet: shared !== undefined,
    providers: Object.fromEntries(
      Object.entries(all)
        .filter(([key]) => key.startsWith(DOCUMENT_FETCH_PROXY_PREFIX))
        .map(([key, value]) => [key.slice(DOCUMENT_FETCH_PROXY_PREFIX.length).toLowerCase(), proxyHostOf(value)]),
    ),
  };
}
