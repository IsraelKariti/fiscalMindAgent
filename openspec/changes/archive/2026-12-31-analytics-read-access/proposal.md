## Why

The owner wants a friend to build Grafana dashboards on the production data: what the agent costs, how much it is used, and how productive it is (how many documents it collects from clients, how many website downloads succeed, how fast it works). Today the only way to read this data is the database admin user or the admin screen, and both show everything: client names, phone numbers, ID numbers, message text, LLM prompts and stored secrets. There is no way to give a person the numbers without the personal data.

## What Changes

- A new database schema `analytics` holds views for an outside analyst. A view shows only ids, statuses, types, code keys, timestamps, durations, token counts and costs. It never shows a name, a phone number, an email address, an ID number, message text, a prompt, a model answer, a file name, file content or a secret.
- The views cover three subjects:
  - cost and usage: every LLM call with its stage, model, tokens, cost and duration;
  - counts: clients, messages, documents and files, each with its dates;
  - productivity: the status of every document item, the events of a document (collected, approved, failed), every website download with its result, and the code steps of the conversation.
- A new database role `analytics_reader` can read the `analytics` schema and nothing else. It cannot write, and it cannot read a table of the app.
- The friend's login user is made by the owner by hand, as a member of `analytics_reader`. Its password is never in the repository. The friend receives only the database address, the user name and the password. He gets no Azure account, no Azure role and no login to the app.
- The login user is limited so that a heavy dashboard cannot slow production down: a time limit per query, a small number of connections, read-only transactions.
- A test fails when a view gains or loses a column without a matching edit of the approved column list, and when a known personal value of a seeded client appears in any view.
- A page in `docs/` describes every view and column in plain words, for the friend.
- After the change is live, the owner gets a click-by-click HTML guide: make the user, open the firewall for the friend's Grafana, check that the user sees only the views, and how to take the access away.

## Capabilities

### New Capabilities

- `analytics-read-access`: the `analytics` views, what they may and may not show, the reader role and its limits, and the guard that keeps personal data out of the views.

### Modified Capabilities

None. No existing requirement changes: the app, the admin screens and the agents behave as before.

## Impact

- One new migration (`116_analytics_views.sql`): the schema, the views, the role and its grants. It is the first migration with a schema, a view, a role or a grant.
- A new database test in the `test:db` list, and its entry in `package.json`.
- A new page `docs/analytics-views.md`, and a short rule in `CLAUDE.md` on how a view changes.
- A later migration that drops or retypes a column a view reads fails until the view is changed in the same migration. This is wanted: the sandbox deploy shows it before production.
- Production: the database firewall today allows Azure services only. The owner adds one rule for the friend's Grafana (by hand, in the guide). Nothing else in Azure changes.
- No change to the app code, the API, the prompts, the agents or the web screens.
