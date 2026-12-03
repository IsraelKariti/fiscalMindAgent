## Context

See `proposal.md` for the motivation. The facts that shape the approach:

- The proxy of a site is a secret (`DOCUMENT_FETCH_PROXY_<PROVIDER>`, a URL with a password). It lives in the **worker's** environment. In production the worker forwards every such variable to the session container (`documentFetchProxyEnv` in `src/config/env.ts` → `containerEnvFor` in `documentFetch/aciSessionPool.ts`); the browser runner inside reads its own environment (`collectProxies` / `proxyFor` in `src/browserRunner/env.ts`) and adds Playwright's `proxy` launch option (`launchOptionsFor` in `src/browserRunner/launch.ts`).
- Both helpers select variables by the prefix `DOCUMENT_FETCH_PROXY_` (with the trailing underscore), so a variable named exactly `DOCUMENT_FETCH_PROXY` is not picked up by either of them today.
- There are two run modes. Production: one Azure container per session (`aci`). Local development: one shared runner that reads the root `.env` (`static`). In `static` mode the worker has no say over the runner's environment.
- The site-access screen is served by the **web app**, a different Azure app than the worker. The web app may not hold the proxy variables, and it should not need them.
- The platform already has a key/value settings table, `app_settings` (`src/db/queries/appSettings.ts`), used by the admin timing settings. Those settings apply without a restart.
- The worker and the runner share a versioned HTTP contract (`RUNNER_PROTOCOL_VERSION` in `src/browserRunner/protocol.ts`, now 5). The worker refuses to start a login against a runner of another version. `protocol.ts` is already imported by both sides.
- The route a session used is already written on its first evidence record by the runner (`egress`), from what the runner really launched with.

## Goals / Non-Goals

**Goals:**

- One proxy address is enough for every site.
- One mechanism for the route choice that works in both run modes.
- The secrets stay only in the environment. Nothing new stores or returns them.
- No migration, and no route changes on deploy or when the shared variable is added.
- A choice changes the next session, with no restart.

**Non-Goals:**

- Editing a proxy address or password from the dashboard.
- Choosing, per site, between several proxies from the dashboard (the per-site variable is the only override, and it is set in the environment).
- A route choice per client or per session.
- Automatic fallback from one route to the other when a login fails.
- Removing the per-site variables.

## Decisions

### 1. One shared variable, the per-site variable stays as an override

New variable `DOCUMENT_FETCH_PROXY`, same URL format. The proxy available to a provider is: its own `DOCUMENT_FETCH_PROXY_<PROVIDER>` when set, else `DOCUMENT_FETCH_PROXY`, else none. The runner's `proxyFor(providerId)` implements that order; a malformed value throws an error naming the variable that held it.

Keeping the override means the Phoenix and Menora settings that exist in production today keep working untouched, and a site can later get a different exit address (if one site blocks the shared one) without code.

*Alternative considered: only the shared variable, drop the per-site ones.* The deploy would then break Phoenix and Menora until the owner edits Azure, and the route of those two sites would silently depend on a stored choice that does not exist yet. Rejected.

*Alternative considered: no new variable, the dashboard switch on any site reuses "some" existing per-site variable.* Which one is arbitrary, and the config would lie about what it is for. Rejected.

### 2. The route is an explicit stored choice with a default that equals today's behavior

One `app_settings` key per provider, `document_fetch_route.<providerId>`, value `proxy` or `direct`. Pressing an option on the screen always upserts the explicit value.

With no key, the default is: `proxy` when the provider has its **own** variable, else `direct`. The shared variable does not move the default. So on deploy, and when the owner adds the shared variable, every site keeps the route it has today.

The default rule is one pure function, `defaultRoute(hasOwnProxy)`, placed with the `FetchRoute` type in `src/browserRunner/protocol.ts`, the file both sides already import. The worker and the runner's script callers use the same definition.

*Alternative considered: a single JSON list of "direct" providers.* It cannot say "proxy" for a site whose default is direct, which is exactly the Harel case. Rejected.

*Alternative considered: a column on a new `fetch_providers` table.* Providers are code, not rows; a table only for one flag needs a migration and a seed for every new provider. Rejected.

### 3. The worker resolves the route and sends it in the start-login request

The start-login body (`POST /sessions`) gets one required field, `route: 'proxy' | 'direct'`. `RUNNER_PROTOCOL_VERSION` goes to 6.

- The worker decides in one new single-purpose function, `resolveFetchRoute(providerId)` in a new module `documentFetch/fetchRoute.ts`, called by `runStartLogin` just before `fetchClient.startLogin`. Its rule is the pure `routeFor(storedChoice, hasOwnProxy)`: a stored `proxy` or `direct` wins; anything else gives `defaultRoute(hasOwnProxy)`.
- The runner obeys: `direct` launches with no proxy and does not read any proxy variable; `proxy` uses `proxyFor(providerId)`, and when that returns nothing the login fails before any browser exists, with an error naming `DOCUMENT_FETCH_PROXY_<PROVIDER>` and `DOCUMENT_FETCH_PROXY`. `launchOptionsFor(providerId, route)` and the pre-launch check in `src/browserRunner/server.ts` carry this.

*Alternative considered: in `aci` mode, leave variables out of the container environment when the choice is "direct".* It needs no protocol change, but it does nothing in `static` mode, so the owner could not check the switch on the local dev stack before production. Two mechanisms for one switch is also more to get wrong. Rejected.

*Alternative considered: the runner reads the choice from the database.* The runner is deliberately isolated from the app's database and config (`docs/agents.md`). Rejected.

### 4. The shared variable is forwarded to the session container

`documentFetchProxyEnv` also returns the exact key `DOCUMENT_FETCH_PROXY` when set, so `containerEnvFor` passes it as a secure value with the others. The runner's `collectProxies` reads the exact key as the shared proxy. The log helper `documentFetchProxiedProviders` keeps listing provider ids and reports the shared proxy as a separate flag, never a value.

### 5. The worker publishes the proxy hosts, as host and port only

At start-up the worker writes the `app_settings` key `document_fetch_proxy_hosts`: a JSON object `{ shared: "host:port" | null, sharedSet: boolean, providers: { <id>: "host:port" | null } }`, built from its own environment by a new pure helper in `src/config/env.ts` (`new URL(value).host`; a value that is not a URL gives `null`). The web app reads this key to draw the cards (host a site would use = its own, else the shared one), to compute the default route (own variable present), and to refuse "proxy" for a site with no proxy at all.

Azure restarts the worker when an app setting changes, so the published object follows the environment without any extra step.

A malformed variable is still reported as a configured proxy, without a host. A session routed through it fails with the existing error that names the variable.

*Alternative considered: the web app reads the variables from its own environment.* That forces the owner to keep the same secret on two Azure apps, and the two can drift. Rejected.

### 6. API shape

- `GET /api/admin/site-access` (existing) gains `routes: [{ provider, nameHe, proxyAvailable, proxyHost, route }]`, one item per built provider, in catalog order. `nameHe` is the site's name from the access catalog. `route` is the stored choice or the default.
- `PUT /api/admin/site-access/routes/:provider` with body `{ "route": "proxy" | "direct" }`. Admin only. 400 for an unknown or not-built provider, and for "proxy" when no proxy is available to the provider. Answers the updated `routes` list. Logs `fetch route changed` with the admin's user id, the provider and the route.

The pure builder of the `routes` list lives beside `buildSiteAccessReport` so it is unit-tested without a database.

### 7. UI

A new group on top of `AdminSiteAccess.tsx`, same card style as the rest of the screen. The switch is a two-button segmented control, not a checkbox, so both routes are named in words. The press saves at once (no confirm dialog; the project bans browser dialogs). All text goes through `web/src/i18n.tsx`.

### 8. The owner's check command tests the available proxy

`scripts/proxyCheck.ts` passes the route explicitly: `proxy` when `proxyFor(providerId)` finds one (own, else shared), else `direct`. It never reads the stored choice. Other script callers of `launchInteractivePage` that pass no route get `defaultRoute` (own variable only), which is what they do today.

## Risks / Trade-offs

- [A site that needs the proxy (Phoenix) is switched to direct by mistake] → its logins fail. The same screen shows the health badge turning to warning, and the evidence summary reads `egress: direct`. One click switches it back.
- [All sites share one exit address, so one site blocking it affects that site's fetches through the proxy] → switch that site back to direct in one click, or give it its own variable with another address.
- [The owner later removes a per-site variable (for example Phoenix) because the shared one replaces it, and the site's default turns to direct] → documented in the migration plan and in `.env.example`: press "through the proxy" on that site's card first, so the choice is stored, then remove the variable.
- [With a shared proxy the tax-authority switch becomes usable; the tax authority drops non-Israeli addresses] → the shared proxy is an Israeli ISP address; the default for the tax authority stays direct, and the evidence shows the route.
- [A stored "proxy" choice outlives the variables] → the login fails with an error naming the variables, never a silent direct connection (spec scenario).
- [A new worker talks to an old runner image] → the existing version check refuses the login with a clear error. The deploy workflow builds and ships both images from the same commit.
- [The published hosts are stale because the worker did not start after a variable changed] → Azure restarts the worker on every app-setting change; locally the owner restarts the dev stack after a `.env` edit.
- [The proxy operator is a third party in the path of more sites] → unchanged trust model: HTTPS stays end to end, the operator sees host names and byte counts only.

## Migration Plan

1. Deploy worker, web app and runner image together (normal deploy). No database migration. No stored choice exists and no shared variable exists, so every site keeps its current route.
2. The owner adds `DOCUMENT_FETCH_PROXY` once to the worker's app settings in the Azure portal, with the existing Bright Data address (the worker restarts and publishes the hosts). Still no route changes.
3. The owner opens `#/site-access` and presses "through the proxy" on the Harel card. The next Harel login goes through the shared proxy; its evidence summary confirms it.
4. Optional, later: to retire a per-site variable, first press "through the proxy" on that site's card (this stores the choice), then remove the variable in Azure.
5. Rollback: redeploy the previous commit. Leftover `document_fetch_route.*` and `document_fetch_proxy_hosts` keys and the `DOCUMENT_FETCH_PROXY` variable are ignored by the old code.
