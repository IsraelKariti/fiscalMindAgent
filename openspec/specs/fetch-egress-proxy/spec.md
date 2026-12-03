# fetch-egress-proxy Specification

## Purpose

Governs the outbound route of a website fetch: how a fetch provider can be sent through an outbound proxy with a fixed address in Israel, how that proxy is configured (one shared proxy, with an optional proxy per provider), how an admin chooses per provider between the proxy and a direct connection, how a session records the route it used, and how the owner verifies the route without a client.

## Requirements

### Requirement: A fetch provider can be routed through a configured outbound proxy
The platform SHALL support an outbound proxy for website fetches, configured by environment variables whose value is a proxy URL of the form `http://user:password@host:port`:

- one shared variable, `DOCUMENT_FETCH_PROXY`, usable by every fetch provider;
- an optional variable per provider, named after the provider id in upper case (`DOCUMENT_FETCH_PROXY_<PROVIDER>`, for example `DOCUMENT_FETCH_PROXY_PHOENIX`), which, when set, SHALL be used for that provider instead of the shared one.

The proxy available to a provider is its own variable when set, otherwise the shared variable, otherwise none. When a session starts with the route "proxy" (see "An admin chooses the route of each provider"), every request the session's browser makes (pages, scripts, styles, downloads, every frame) SHALL go through the proxy available to its provider, with the configured credentials. When a session starts with the route "direct", its browser SHALL launch with no proxy, whatever variables are set. The variables SHALL be read at session start, so changing them needs no code change and no rebuild of the browser image. A session routed "proxy" whose available proxy value is malformed (not a URL, missing host), or for whose provider no proxy is available at all, SHALL fail its login with an error naming the variable or variables, never silently fall back to a direct connection.

#### Scenario: Phoenix session goes through the proxy
- **WHEN** `DOCUMENT_FETCH_PROXY_PHOENIX` is set to a valid proxy URL, the route of Phoenix is "proxy", and a Phoenix session starts
- **THEN** the login page, its login script from the second Phoenix host, the code screen and every PDF download are requested through that proxy, and Phoenix sees the proxy's exit address

#### Scenario: Harel session goes through the shared proxy
- **WHEN** `DOCUMENT_FETCH_PROXY` is set to a valid proxy URL, no `DOCUMENT_FETCH_PROXY_HAREL` exists, the route of Harel is "proxy", and a Harel session starts
- **THEN** every request of the Harel browser goes through the shared proxy, and Harel sees the shared proxy's exit address

#### Scenario: A provider's own variable wins over the shared one
- **WHEN** both `DOCUMENT_FETCH_PROXY` and `DOCUMENT_FETCH_PROXY_PHOENIX` are set to different proxies, the route of Phoenix is "proxy", and a Phoenix session starts
- **THEN** the Phoenix browser uses the proxy of `DOCUMENT_FETCH_PROXY_PHOENIX`

#### Scenario: Other providers stay direct
- **WHEN** only `DOCUMENT_FETCH_PROXY_PHOENIX` is set, no admin ever chose a route for Harel, and a Harel session starts
- **THEN** the Harel browser connects directly, as today, with no proxy setting

#### Scenario: Proxy variable is malformed
- **WHEN** `DOCUMENT_FETCH_PROXY_PHOENIX` holds a value that is not a proxy URL, the route of Phoenix is "proxy", and a Phoenix session starts
- **THEN** the login fails at once with an error naming `DOCUMENT_FETCH_PROXY_PHOENIX`, the client receives the canned login-failed message, and no request leaves the browser directly

#### Scenario: Route is proxy but no proxy is available
- **WHEN** the route of Harel is "proxy", and at session start neither `DOCUMENT_FETCH_PROXY` nor `DOCUMENT_FETCH_PROXY_HAREL` is set
- **THEN** the login fails at once with an error naming both variables, the client receives the canned login-failed message, and no request leaves the browser directly

### Requirement: Proxy settings reach the session container as secrets and never leak
In container mode the worker SHALL pass the shared `DOCUMENT_FETCH_PROXY` variable, when set, and every configured `DOCUMENT_FETCH_PROXY_<PROVIDER>` variable to the session container as secure environment values, and nothing else about the proxy. The proxy password SHALL never appear in logs, audit events, evidence records, error messages, stored settings or API responses; wherever the route is reported, only the proxy host (and port) SHALL be shown.

#### Scenario: Container receives the variable
- **WHEN** the worker provisions a session container while `DOCUMENT_FETCH_PROXY_PHOENIX` is set
- **THEN** the container has that variable with the same value as a secure value, and a container listing in Azure does not show the value

#### Scenario: Container receives the shared variable
- **WHEN** the worker provisions a session container while `DOCUMENT_FETCH_PROXY` is set
- **THEN** the container has that variable with the same value as a secure value, and a container listing in Azure does not show the value

#### Scenario: Login error mentions the proxy
- **WHEN** the proxy refuses the credentials and the login fails
- **THEN** the recorded error names the proxy host and the refusal, and contains neither the username nor the password

### Requirement: Every session records the route it used
The first evidence record of a session and the worker's session-start log line SHALL state the route: `direct`, or `proxy` with the proxy host. The admin evidence gallery SHALL show the route on the session summary, so an admin reading a failed login sees at once whether the fetch left through the proxy.

#### Scenario: Gallery shows the proxy route
- **WHEN** an admin opens the evidence of a Phoenix session that ran with the proxy configured
- **THEN** the session summary reads "egress: proxy brd.superproxy.io:<port the zone shows>" (host and port only)

#### Scenario: Gallery shows a direct route
- **WHEN** an admin opens the evidence of a session of a provider with no configured proxy
- **THEN** the session summary reads "egress: direct"

### Requirement: The owner can verify a provider's route without a client
A command-line check, run with a provider id, SHALL launch the runner's browser with the proxy available to that provider (its own variable, otherwise the shared one, otherwise no proxy) and the same flags a session uses, and SHALL print the route, the exit address the internet sees and the HTTP status of that provider's check URL (for Phoenix: the login script on the second Phoenix host). The check SHALL ignore the admin route choice: it always tests the available proxy, so the owner can verify a proxy before switching a provider to it. It SHALL exit non-zero when the status is not 200, so it can be used as a go/no-go check after the proxy is set up and after each deploy. It SHALL run on the owner's machine against the root `.env`; checking the production value means putting that value in the local `.env` for the run (the production worker image has no Chrome).

#### Scenario: Check passes with the proxy
- **WHEN** the owner runs the check for `phoenix` with a working Israeli ISP proxy configured
- **THEN** it prints the proxy's exit address, prints status 200 for the Phoenix login script, and exits 0

#### Scenario: Check fails with a dead proxy
- **WHEN** the owner runs the check for `phoenix` with a proxy whose credentials were refused or whose address no longer answers
- **THEN** it prints the proxy's refusal or connection error instead of an exit address, and exits non-zero

#### Scenario: Check uses the shared proxy for a provider without its own
- **WHEN** only `DOCUMENT_FETCH_PROXY` is set and the owner runs the check for `harel`
- **THEN** the check goes through the shared proxy and prints the shared proxy's exit address

#### Scenario: Check runs while the provider is switched to direct
- **WHEN** the route of `harel` is "direct", a proxy is available to Harel, and the owner runs the check for `harel`
- **THEN** the check still goes through that proxy and prints the proxy's exit address

### Requirement: An admin chooses the route of each provider
The platform SHALL keep one route per fetch provider: "proxy" or "direct". An admin SHALL be able to choose the route of a provider from the dashboard, with no deploy, no restart and no edit of the environment. The choice SHALL be stored by the platform and SHALL survive restarts and deploys. Only an admin SHALL be able to read or change it.

While no admin has chosen for a provider, its route SHALL be "proxy" when the provider has a variable of its own (`DOCUMENT_FETCH_PROXY_<PROVIDER>`) and "direct" otherwise, also when the shared variable is set. So setting the shared variable SHALL change no provider's route by itself, and every provider behaves exactly as before this requirement existed until an admin chooses.

Choosing "proxy" for a provider to which no proxy is available (no shared variable and no variable of its own) SHALL be refused with a clear error and SHALL leave the stored choice unchanged. An unknown provider id SHALL be refused. Each change SHALL be written to the application log with the admin's user id, the provider and the new choice.

#### Scenario: Admin switches Harel to the shared proxy
- **WHEN** `DOCUMENT_FETCH_PROXY` is set, Harel has no variable of its own, and an admin sets the route of Harel to "proxy"
- **THEN** the next Harel session's browser sends every request through the shared proxy, and no deploy, restart or environment edit happened in between

#### Scenario: Admin switches Phoenix to direct
- **WHEN** `DOCUMENT_FETCH_PROXY_PHOENIX` is set and an admin sets the route of Phoenix to "direct"
- **THEN** the next Phoenix session's browser connects directly with no proxy, although the variable is still set

#### Scenario: Nobody chose, provider has its own variable
- **WHEN** `DOCUMENT_FETCH_PROXY_PHOENIX` is set and no admin ever chose a route for Phoenix
- **THEN** Phoenix sessions go through its proxy, as before

#### Scenario: Shared variable added, nobody chose
- **WHEN** the owner sets `DOCUMENT_FETCH_PROXY`, Harel has no variable of its own, and no admin ever chose a route for Harel
- **THEN** Harel sessions still connect directly

#### Scenario: Proxy chosen with no proxy available
- **WHEN** neither `DOCUMENT_FETCH_PROXY` nor `DOCUMENT_FETCH_PROXY_MIGDAL` is set and an admin asks for the "proxy" route for Migdal
- **THEN** the request is refused with an error that says no proxy is configured, and Migdal keeps running direct

#### Scenario: Non-admin tries to change a route
- **WHEN** a request without an admin session asks to change a provider's route
- **THEN** the request is refused like every other admin route and the stored choice does not change

### Requirement: The route is decided when a session starts its login
The route of a session SHALL be decided once, when its login starts, from the choice stored at that moment (or the default, when none is stored). A session whose login already started SHALL keep its route until it ends, even when the choice changes meanwhile. The decision SHALL work the same way in both run modes (one container per session, and the single shared runner of local development). The first evidence record of the session and the session-start log line SHALL state the route the session really used, so a changed choice can be verified on the next session.

#### Scenario: Choice changes during a running session
- **WHEN** a Harel session started through the proxy is waiting for the client's one-time code and an admin switches Harel to "direct"
- **THEN** that session finishes through the proxy, and the next Harel session starts direct

#### Scenario: Evidence shows the route after a switch
- **WHEN** an admin switches Phoenix to "direct" and a Phoenix session then runs
- **THEN** the session summary in the evidence gallery reads "egress: direct"

#### Scenario: Local development runner
- **WHEN** the platform runs with the single shared runner, `DOCUMENT_FETCH_PROXY` is set in the root `.env`, and an admin set the route of Harel to "proxy"
- **THEN** a Harel session started locally launches its browser through the shared proxy, and its evidence summary reads "egress: proxy" with the proxy's host and port

### Requirement: The platform reports which proxy each provider would use, without the secret
The platform SHALL make known to the admin dashboard, for every provider, whether a proxy is available to it and that proxy's host and port (the provider's own when set, otherwise the shared one). The user name and password of a proxy SHALL never be part of that information, of any API response, or of any stored setting other than the environment variables themselves. The information SHALL reflect the environment of the process that starts the sessions, and SHALL be refreshed whenever that process starts.

#### Scenario: Provider with its own proxy
- **WHEN** `DOCUMENT_FETCH_PROXY_PHOENIX` is `http://user:secret@brd.superproxy.io:44445` and the dashboard asks for the routes
- **THEN** Phoenix is reported with a proxy at `brd.superproxy.io:44445`, and neither `user` nor `secret` appears in the response

#### Scenario: Provider that would use the shared proxy
- **WHEN** `DOCUMENT_FETCH_PROXY` is `http://user:secret@brd.superproxy.io:33335` and Migdal has no variable of its own
- **THEN** Migdal is reported with a proxy at `brd.superproxy.io:33335`

#### Scenario: No proxy at all
- **WHEN** neither the shared variable nor a Migdal variable exists
- **THEN** Migdal is reported as having no proxy

#### Scenario: Shared variable added later
- **WHEN** the owner adds `DOCUMENT_FETCH_PROXY` to the environment and the session-starting process restarts
- **THEN** every provider is reported as having a proxy, with no code change
