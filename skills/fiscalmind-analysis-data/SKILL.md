---
name: fiscalmind-analysis-data
description: Reads the FiscalMind data pages for analysis through the user's signed-in Chrome and computes statistics from them - model usage and cost per accountant, agent, client, day, call or conversation turn; clients and their messages; documents asked, collected and approved and how long it took; website downloads and why they failed. Use when the user asks for numbers, statistics, cost, usage or success rates of the FiscalMind platform, of an accountant or of its clients.
compatibility: Needs browser tools that can open a tab and run JavaScript in it (Claude in Chrome), and a Chrome that is signed in to the FiscalMind site.
---

# FiscalMind analysis data

FiscalMind is a platform where AI agents collect tax documents from the clients of accountants. Its admin API has **data pages for analysis**: plain rows with no personal data (ids, types, statuses, dates, counts, token counts, costs). This skill tells you how to read them and compute what the user asks for.

You read them **through the user's own browser**. The user's sign-in in Chrome is the only credential. There is no key and no password, and you must never ask for one.

## 1. What you need

- Browser tools that can open a new tab and run JavaScript in it (Claude in Chrome).
- The user signed in to the site. The site is `https://agent.fiscalmind.app`. Use another address only when the user names one.

If you have no browser tools, say so in one sentence and stop. Do not try to fetch the addresses any other way: they answer only to a signed-in browser.

## 2. Read the list first

Open a **new tab** directly on this address:

```
https://agent.fiscalmind.app/api/admin/analysis-data
```

It returns JSON. Read it as page text. It holds:

- `howToRead`: the rules of every page.
- `pages`: the data pages **this user** may read. Each has its `name`, `rowIs` (what one row is), `address`, `timeColumn`, `filters` and `columns` (name, kind, and one line that says what the column means).

Never open a screen of the site (the dashboard, a client, a conversation). Open only addresses under `/api/admin/analysis-data`.

## 3. Use only what the list returns

The list is the only source for the names of the pages and the columns. Do not guess a page or a column, and do not reuse one from an earlier conversation: read the list again.

Each user sees only the pages the owner of the platform opened for them. When the question needs a page that is not in the list, tell the user: this data is not open to you, and the owner of the platform can open it on your permissions page. Then answer the part you can.

When `pages` is empty, the user has no data page at all. Say so and stop.

## 4. Read a page inside the tab, and bring back only the result

A page can hold many thousands of rows, and the answer of a browser tool is short. So never bring rows back. Run **one script in the tab** that reads every reply, counts and adds up inside the tab, and returns a small result.

Rows come oldest first. One reply holds at most `limit` rows (the maximum is 5000). When `next` is not null, send it back unchanged as `after` to get the rows that follow. Stop when `next` is null.

A script of this shape works for every page. Change the address, the filters and the lines that count:

```js
(async () => {
  const address = '/api/admin/analysis-data/PAGE-NAME-FROM-THE-LIST';
  const params = new URLSearchParams({ from: '2026-11-01', to: '2026-11-30', limit: '5000' });
  const result = {};
  let rows = 0;
  let after = null;
  do {
    if (after) params.set('after', after);
    const response = await fetch(`${address}?${params}`, { credentials: 'include' });
    const reply = await response.json().catch(() => ({}));
    if (!response.ok) return JSON.stringify({ failed: response.status, ...reply });
    for (const row of reply.rows) {
      // Count or add up here, by the columns the list gave for this page.
      const group = row.clientId ?? 'none';
      result[group] = (result[group] ?? 0) + 1;
    }
    rows += reply.rows.length;
    after = reply.next;
  } while (after);
  return JSON.stringify({ rows, result });
})();
```

Keep the returned text small: totals, a top ten, or one line per day. If the result is still large, group it more, or ask for it in two scripts.

To join two pages (for example, cost per client next to the documents of that client), read both pages in the same script and join them by their id columns inside the tab.

## 5. Filters

Every filter is optional. The list says which id filters a page accepts.

- `accountantId`, `agentInstanceId`, `clientId`: one accountant, one agent, one client.
- `from`, `to`: a day (`2026-11-01`) or a moment with its time zone (`2026-11-01T08:00:00Z`). A day in `to` includes the whole day. They apply to the `timeColumn` of the page. All dates are UTC.
- `limit`: rows per reply, up to 5000.
- `after`: the `next` of the previous reply.

Always send dates when the question is about a period. It is faster, and it keeps the request under the time limit.

## 6. When a request is refused

- Status `401`: the user is not signed in. Ask them to sign in to the site in Chrome, then read the list again.
- Status `403` with code `no_permission`: this page is not open to this user. Tell them the owner can open it. Do not try another address to get the same data.
- Status `403` with another text: the user is not an admin of the platform. Say so and stop.
- Status `400` with code `bad_parameter`: the field `parameter` names the parameter that is wrong, and `error` says what it must be. Fix it and ask again.
- Status `503` with code `too_slow`: the request ran too long and was stopped. Ask again with narrower dates, or one client or one agent at a time.

## 7. Rules

- **Read only.** These pages only answer GET. Never send a request that changes something, on these addresses or on any other address of the site.
- **People are ids.** No page holds a name, a phone, an email address, the text of a message or the content of a file. Do not try to find out who an id is, and do not open another part of the site to look it up. Give the answer by id.
- **Test clients and deleted clients are in the data.** The clients page marks them (`isTest`, `deletedAt`). Leave both out unless the user asks for them, and say in the answer that you left them out. When the user has no clients page, say that test clients may be inside the numbers.
- **Say what the numbers are.** Give the period, the filters, how many rows you read, and the columns you used. Costs are US dollars.
- **Do not invent.** When a value is empty in the data, say that it is not recorded. Read the `meaning` of a column before you use it: some dates are recorded only in some cases.
