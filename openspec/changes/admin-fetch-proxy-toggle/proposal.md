## Why

Today the outbound route of a website download is fixed by an Azure setting: a site with a `DOCUMENT_FETCH_PROXY_<PROVIDER>` variable always goes through the proxy, every other site always goes directly from Azure. Changing the route of one site means adding or removing a secret in the Azure portal and restarting the worker. On 2026-12-03 the Harel reports page failed twice from Azure for one client, and the owner wanted to try Harel through the Bright Data proxy at once, and go back if it did not help. That should be one click in the admin dashboard, and one proxy address should be enough for every site.

## What Changes

- One shared proxy setting for all sites: a new variable `DOCUMENT_FETCH_PROXY` (same URL format as today's per-site variables). Any site can be routed through it.
- The per-site variables `DOCUMENT_FETCH_PROXY_<PROVIDER>` stay as an optional override. A site that has its own variable uses it instead of the shared one, so Phoenix and Menora keep working with no edit in Azure.
- The admin site-access screen (`#/site-access`) gets a new group, "outbound route", with one card per built site. Each card has a two-way switch: "through the proxy" or "directly from Azure".
- The proxy addresses and passwords stay only in the worker's environment. The dashboard never shows, stores or edits them. It stores only the choice per site.
- A site's switch is disabled only when no proxy exists for it at all: no shared variable and no variable of its own.
- Default, when no admin ever chose: a site with its own variable goes through the proxy, every other site goes directly. This is exactly today's behavior, so adding the shared variable changes no route until an admin moves a switch.
- The choice is read when a session starts its login. A session that is already running keeps the route it started with.
- The worker tells the browser runner the chosen route in the start-login request, so the switch works the same way in production (one container per session) and in local development (one shared runner).
- A site switched to the proxy with no proxy available fails its login with an error that names the variables. It never falls back to a direct connection without saying so.
- The route a session really used keeps being written on its first evidence record and shown in the evidence gallery (`egress: direct` or `egress: proxy host:port`), so the effect of the switch can be checked on the next session.
- The worker publishes, at start-up, the host and port of the shared proxy and of each per-site proxy (never the user name or password), so the web app can draw the switches without holding the secrets itself.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `fetch-egress-proxy`: a shared proxy for all providers is added beside the per-provider one; the route of a provider is decided by an admin choice instead of only by the presence of a variable; the shared variable reaches the session container as a secret like the others; the owner's command-line check tests the proxy a provider would use, whatever the switch says.
- `admin-site-access`: the screen gains the "outbound route" group with one switch card per built site.

## Impact

- **Worker** (`src/agents/declarationOfCapital/documentFetch/`, `src/config/env.ts`): resolves the route at start-login and passes it to the runner; forwards the shared variable to the session container; publishes the proxy hosts at start-up.
- **Browser runner** (`src/browserRunner/`): reads the shared variable as the fallback of a provider's own; the start-login request carries the route. The worker↔runner protocol version goes from 5 to 6, so the runner image must be rebuilt and deployed together with the worker (the deploy workflow already does both).
- **Web API** (`src/api/`): the site-access report carries the route cards; one new admin route saves a choice.
- **Web UI** (`web/src/components/admin/AdminSiteAccess.tsx`, `web/src/i18n.tsx`): the new group and the switch.
- **Storage**: keys in the existing `app_settings` table. No migration.
- **Azure**: the owner adds `DOCUMENT_FETCH_PROXY` once to the worker's app settings (the existing Bright Data address). No per-site setting is needed after that.
- **Docs**: `.env.example`, `docs/agents.md`, `docs/pipeline.md`.
- **Not affected**: the existing per-site variables and their sites' routes, the evidence format, the conversation with the client.
