## 1. Shared proxy variable

- [x] 1.1 In `src/browserRunner/env.ts` read the exact key `DOCUMENT_FETCH_PROXY` as the shared proxy and make `proxyFor(providerId)` return the provider's own proxy when set, else the shared one, else null; a malformed value throws an error naming the variable that held it. Verify by extending `tests/runnerProxyEnv.test.ts`: own wins over shared, shared is used when there is no own, null when neither, and each malformed case names the right variable.
- [x] 1.2 In `src/config/env.ts` make `documentFetchProxyEnv` also return the exact key `DOCUMENT_FETCH_PROXY` when set (so `containerEnvFor` forwards it as a secure value), and keep `documentFetchProxiedProviders` listing provider ids only, with the shared proxy reported separately. Verify by extending `tests/fetchProxyEnv.test.ts`: the container environment holds the shared variable as a secure value, and the provider list does not contain an entry for it.
- [x] 1.3 Add a pure helper in `src/config/env.ts` that turns the proxy variables into `{ shared, sharedSet, providers }` with host and port only (a value that is not a URL gives `null`). Verify in `tests/fetchProxyEnv.test.ts`: the result holds hosts and ports, never a user name or a password, and a malformed value gives `null`.
- [x] 1.4 Publish that object to the `app_settings` key `document_fetch_proxy_hosts` when the worker starts (`src/worker.ts`). Verify by starting the worker locally with `DOCUMENT_FETCH_PROXY` in `.env` and reading the row: it holds the shared host and port and no secret.

## 2. Route rule and storage

- [x] 2.1 Add the `FetchRoute` type (`'proxy' | 'direct'`) and the pure `defaultRoute(hasOwnProxy)` to `src/browserRunner/protocol.ts`. Verify with a test: own variable → proxy, no own variable → direct.
- [x] 2.2 Add `documentFetch/fetchRoute.ts` with the pure `routeFor(storedChoice, hasOwnProxy)` (a stored `proxy` or `direct` wins, anything else gives the default), the key name helper `document_fetch_route.<providerId>`, and `resolveFetchRoute(providerId)` that reads the key from `app_settings` and the worker's environment. Verify with a new `tests/fetchRoute.test.ts` (stored proxy, stored direct, no key with and without an own variable, a junk stored value, the shared variable alone does not give proxy) and add that file to the `test` script in `package.json`.

## 3. Runner contract

- [x] 3.1 Add the required field `route` to the start-login body in `src/browserRunner/server.ts`, pass it to `launchOptionsFor(providerId, route)` in `src/browserRunner/launch.ts`: `direct` launches with no proxy and reads no proxy variable; `proxy` with no proxy available fails before any browser exists with an error naming `DOCUMENT_FETCH_PROXY_<PROVIDER>` and `DOCUMENT_FETCH_PROXY`. Bump `RUNNER_PROTOCOL_VERSION` to 6 with a history line. Verify by extending `tests/runnerProxyEnv.test.ts`: `direct` gives no `proxy` launch option and `egress: direct` even with variables set; `proxy` gives the available proxy; `proxy` with none throws the named error; a malformed variable throws only for `proxy`.
- [x] 3.2 Add the `route` argument to `DocumentFetchClient.startLogin` and its three implementations in `documentFetch/fetchClient.ts` (HTTP, container, mock), sending it in the request body. Verify with `npm run typecheck`.
- [x] 3.3 In `runStartLogin` (`documentFetch/runner.ts`) call `resolveFetchRoute(spec.id)` just before `fetchClient.startLogin`, pass the result, and add the route to the start-login log line. Verify with `npm run typecheck` and by reading the log line of a local session.
- [x] 3.4 Make `scripts/proxyCheck.ts` pass the route explicitly (`proxy` when a proxy is available to the provider, else `direct`), keep other callers of `launchInteractivePage` on `defaultRoute`, and update the script's header comment (shared variable, ignores the dashboard switch). Verify by running `npm run proxy:check -- harel` locally with only `DOCUMENT_FETCH_PROXY` set: it prints `egress: proxy ...` and the proxy's exit address.

## 4. Admin API

- [x] 4.1 Add the pure builder of the `routes` list (one item per built provider, catalog order, `{ provider, nameHe, proxyAvailable, proxyHost, route }`) beside `buildSiteAccessReport`, and return it from `loadSiteAccessReport`. Verify by extending `tests/siteAccessReport.test.ts`: one item for a site with two products; no item for a site that is not built; the host is the site's own when set, else the shared one; the default route is proxy only with an own variable; a stored choice is honored; no proxy at all gives `proxyAvailable: false` and `direct`.
- [x] 4.2 Add `PUT /api/admin/site-access/routes/:provider` (admin only) in `src/api/admin.ts` and `src/api/router.ts`: validates the body, refuses an unknown provider and "proxy" for a provider with no proxy available (400, stored choice unchanged), upserts the key, logs `fetch route changed` with the admin's user id, answers the updated `routes`. Verify with requests against the local dev stack: a valid change answers 200 with the new route, "proxy" with no proxy available answers 400, a request without an admin session is refused.

## 5. Site-access screen

- [x] 5.1 Add the `routes` types and the save call to `web/src/api.ts`, and the Hebrew and English strings (group title, the two options, the "no proxy" note, the "applies from the next login" note) to `web/src/i18n.tsx`. Verify with `npm run typecheck`.
- [x] 5.2 Add the "נתיב יציאה" group above the catalog groups in `web/src/components/admin/AdminSiteAccess.tsx`: one card per item, a two-button switch, the proxy host in small text, the switch disabled with the note when no proxy is available, disabled while saving, failure shown in the page's error banner, no browser dialog. Verify in the local UI (headless Playwright with a minted admin cookie, as in the project's local UI check): the cards render, a press changes the marked option without a reload, and with no proxy variables every switch is disabled.

## 6. Docs

- [x] 6.1 Update the "Egress proxy per provider" paragraph in `docs/agents.md` (shared variable and override order, the dashboard switch, the default rule, `route` in the start-login body, the `app_settings` keys, protocol version 6). Verify by reading it against `design.md`.
- [x] 6.2 Update the proxy comment in `.env.example`: document `DOCUMENT_FETCH_PROXY` as the shared setting, the per-site variable as an override, the default rule, and the order "store the choice, then remove a per-site variable"; remove the uncommitted `DOCUMENT_FETCH_PROXY_HAREL` line. Verify the file lists `#DOCUMENT_FETCH_PROXY=` and no HAREL line.
- [x] 6.3 List `resolveFetchRoute` in `docs/pipeline.md` on the row of the website-login start, so the route decision is one named function there. Verify the row names the function and its file.

## 7. End-to-end check

- [x] 7.1 Run `npm run typecheck` and `npm test`; both pass.
- [ ] 7.2 On the local dev stack (the owner runs `npm run dev`), with only `DOCUMENT_FETCH_PROXY` set: open `#/site-access`, confirm the Harel card marks "directly from Azure" and its switch is enabled; press "through the proxy", start a Harel fetch for a test client, and verify the session's evidence summary reads `egress: proxy <host:port>`; press "directly from Azure", start another, and verify it reads `egress: direct`.
