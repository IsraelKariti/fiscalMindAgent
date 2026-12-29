## Why

The owner wants to give one more person (a limited admin) the numbers of the platform, so that this person can analyze them with his own Claude: how much an accountant uses the models (per client, per day, per LLM call, per conversation), and how well the agent works (how many clients, how many documents were collected for each, how long it took, which website downloads worked).

Today no permission fits. The rows that show these numbers were made for reading screens, and they show personal data with the numbers: `screen.llm_calls` opens the full request, the answer and the file of every client, and the "view as" rows show names, phones and messages, one client at a time. There is no way to give a person the numbers without the personal data, and no way for a script to read them in bulk.

The owner chose to give this access inside the app, as switches on the person's permissions page, and not as a database user (the other plan, `analytics-read-access`, which stays as it is and is not built by this change).

## What Changes

- New read-only data pages in the admin API, made for a script and not for a screen. A data page returns plain rows of one kind (LLM calls, clients, messages, documents, document events, files, website downloads, agents). A row holds only ids, types, statuses, code keys, dates, durations, token counts and costs.
- A data page never returns a name, a phone number, an email address, an ID number, the text of a message, a prompt, a model answer, a file name, the content of a file, free text, or a secret.
- Every data page can be filtered by accountant, agent, client and dates, and is read in large pages one after the other, so a script can read all the rows and group them as it wants.
- Four new permissions, one per subject, each a switch on the person's page:
  - usage and cost (the LLM calls);
  - clients and messages (the agents, the clients, the messages);
  - documents and files (the documents, the document events, the files);
  - website downloads.
- The four permissions need no other permission. A person can hold them alone, with no screen of the admin panel.
- One request lists the data pages a person may read: what a row is, the address, the filters and every column with one line that explains it. A script or a tool reads this list first.
- A skill for the person's Claude (the open Agent Skills format: a folder with one `SKILL.md` file). The owner sends it to the person as one zip file. It tells his Claude how to read the data pages from his signed-in Chrome: read the list first, then the pages. The skill holds no secret, no data and no list of columns.
- The access level "sees everything, changes nothing" also gives the four new permissions. A person who holds that level today keeps it.
- A test fails when a data page gains or loses a column without a matching edit of the approved column list, and when a known personal value of a seeded client appears in any reply of a data page.
- A page in `docs/` describes every data page and column in plain words.

Not in this change: a new screen or tab of the admin panel (the owner removed it), ready totals or charts (the pages give rows, the reader's script computes), a record of who read which data page, a database user or a firewall rule, and any change to the other plan `analytics-read-access`.

An MCP server was considered and dropped by the owner: it needs its own key or sign-in, which is too much for this need. A fixed address such as `/llms.txt` was considered and dropped too: no Claude app reads it by itself, and it is public.

## Capabilities

### New Capabilities

- `analysis-data`: the data pages for analysis: which pages exist, what a row may and may not hold, the filters, the paging, the list that describes them, the skill that teaches an AI assistant to read them, and the guard that keeps personal data out.

### Modified Capabilities

- `admin-permissions`: a sixth group of permissions (analysis data) with four rows. The list of permissions is no longer "exactly five groups".
- `user-permissions`: the access level "sees everything, changes nothing" also holds every analysis data row.

Both capabilities get their current text from the change `granular-permissions`, which is implemented and not archived yet. This change is applied and archived after it.

## Impact

- New code: `src/api/analysisData/` (one file per data page with its columns and its query, the handlers, the paging), new routes in `src/api/router.ts`, each behind `requirePermission`.
- `src/api/permissions/catalog.ts`: a new group `data`, a new card of the person page, four new rows; the shortcut "sees everything" gains the group. `tests/permissionCatalog.test.ts` follows.
- One migration (`118`): gives the four new rows to every person who holds the whole "sees everything" set today, and adds an index when a data page needs one. No new table and no new column.
- Web: no change. The person page draws its cards from the catalog, so the four switches appear by themselves.
- A new folder `skills/fiscalmind-analysis-data/` with `SKILL.md`, a script that packs it into one zip file, and a test that keeps the skill in step with the routes.
- Tests: a new database test in the `test:db` list (approved columns, personal markers, filters, paging); `tests/adminRoutesGuarded.test.ts` covers the new routes as they are added.
- Docs: a new page `docs/analysis-data.md`, the "Admin permissions" part of `docs/agents.md`, and a short rule in `CLAUDE.md` on how a data page changes.
- Production: a read of a data page is one more query on the small database machine. Each request is limited in rows and in time.
- No change to the agents, the prompts, the conversations, the accountant's workspace, the admin screens or the web app.
