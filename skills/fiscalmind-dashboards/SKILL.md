---
name: fiscalmind-dashboards
description: Builds a dashboard for the FiscalMind admin panel as one HTML file and pushes it to the platform, or changes a dashboard that is already there. The dashboard reads live numbers (model usage and cost, clients, documents, website downloads) from the FiscalMind data pages for analysis when it is opened. Use when the user asks to make, build, push, upload, change, update or rename a FiscalMind dashboard, or pastes a FiscalMind dashboards address.
compatibility: Needs browser tools that can open a tab and run JavaScript in it (Claude in Chrome), a Chrome that is signed in to the FiscalMind site, and a shell with curl.
---

# FiscalMind dashboards

FiscalMind is a platform where AI agents collect tax documents from the clients of accountants. Its admin panel has a **dashboards** tab. A dashboard there is **one HTML file** that an admin builds on his own machine and pushes to the platform. This skill tells you how to build that file, how to read live numbers in it, and how to push it.

The user's sign-in in Chrome is the only lasting credential. There is no key and no password, and you must never ask for one.

## 1. What you need

- Browser tools that can open a new tab and run JavaScript in it (Claude in Chrome).
- The user signed in to the site. The site is `https://agent.fiscalmind.app`. Use another address only when the user names one, and then use it in every address below.
- A shell with `curl`. In Windows PowerShell write `curl.exe`, not `curl`.

If you have no browser tools, say so in one sentence and stop.

Never open a screen of the site (the dashboard, a client, a conversation). Open only the JSON addresses this skill names, each in a **new tab**.

## 2. What a dashboard file is

One file, `dashboard.html`. When the platform shows it, the file is closed off from everything else. So:

- **Everything is inside the file.** Scripts and styles are inline (`<script>...</script>`, `<style>...</style>`). A picture is inline SVG or a `data:` address. A chart library is pasted into the file whole.
- **No network.** A `<script src>`, a `<link href>`, a web font, a picture from an address, `fetch` and `XMLHttpRequest` do not work. They fail silently.
- **No `eval`** and no `new Function`. A library that builds code from text does not work. Drawing a chart with plain SVG or `<canvas>` always works.
- **No cookies, no `localStorage`**, no popup, no form that is sent, no link that leaves the page. The one way to lead the person somewhere is the button of section 4.1, which opens the conversation of a client.
- **The `<title>` is the name of the dashboard.** It is required, 1 to 120 characters. To rename a dashboard, change the title and push again.
- **`<meta name="description" content="...">`** is the description on the card. It is optional. Keep it to one sentence.
- At most 2 MB.
- The dashboard is shown in the full width of the screen, inside a frame with its own scroll. Give the page its own background color, and make it work at any width.
- Write the dashboard in the language the user asks for. For Hebrew use `<html lang="he" dir="rtl">`.

## 3. Live numbers

A dashboard does not hold its numbers. It **asks the screen around it** for rows of a data page for analysis, when it loads. The screen reads them from the server with the permissions of the person who is looking.

Paste this script into the file as it is:

```html
<script>
// Asks the screen around the dashboard for rows of one data page for analysis.
function fmData(page, filters) {
  return new Promise(function (resolve, reject) {
    // Opened from the disk, there is no screen: answer from the sample rows of this file.
    if (window.top === window) {
      resolve({ rows: (window.FM_SAMPLE_ROWS && window.FM_SAMPLE_ROWS[page]) || [], next: null });
      return;
    }
    var id = 'q' + Math.random().toString(36).slice(2);
    function onReply(event) {
      var reply = event.data;
      if (event.source !== window.top || !reply || reply.type !== 'fm-dashboard-data-reply' || reply.id !== id) return;
      window.removeEventListener('message', onReply);
      if (reply.ok) resolve({ rows: reply.rows, next: reply.next });
      else reject({ code: reply.code, parameter: reply.parameter });
    }
    window.addEventListener('message', onReply);
    window.top.postMessage({ type: 'fm-dashboard-data', version: 1, id: id, page: page, filters: filters || {} }, '*');
  });
}
// Every row of a data page for these filters: follows `next` to the end.
async function fmAllRows(page, filters) {
  var rows = [];
  var after = null;
  do {
    var reply = await fmData(page, Object.assign({ limit: 5000 }, filters, after ? { after: after } : {}));
    rows = rows.concat(reply.rows);
    after = reply.next;
  } while (after);
  return rows;
}
</script>
```

Use it like this:

```js
const from = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
fmAllRows('PAGE-NAME-FROM-THE-LIST', { from: from })
  .then(function (rows) { /* count, add up and draw here */ })
  .catch(function (refusal) { /* show the line of section 3.3 in this part */ });
```

### 3.1 The names of the pages and the columns

Never guess the name of a data page or of a column, and do not reuse one from an earlier conversation. Open a **new tab** directly on this address and read it as page text:

```
https://agent.fiscalmind.app/api/admin/analysis-data
```

It returns `pages`: each data page the user may read, with its `name`, `rowIs` (what one row is), `timeColumn`, `filters` and `columns` (name, kind and one line of meaning). Use only what this list returns. Read the `meaning` of a column before you use it.

When the user wants numbers of a page that is not in his list, tell him: this data is not open to you, and the owner of the platform can open it on your permissions page.

### 3.2 The filters

`fmData` passes only these filters, and drops any other:

- `accountantId`, `agentInstanceId`, `clientId`: one accountant, one agent, one client.
- `from`, `to`: a day (`2026-11-01`) or a moment with its time zone. They apply to the `timeColumn` of the page. All dates are UTC.
- `limit`: rows per reply, up to 5000.
- `after`: the `next` of the previous reply, unchanged.

Always send `from`. Compute it from today's date in the script, so the dashboard shows a moving period (the last 30 days) and not a fixed month.

### 3.3 The rules of live numbers

- **Read once, when the dashboard loads.** Set no timer and no loop that reads again (`setInterval`, `setTimeout` that asks again). The screen answers the same question once per opening anyway: asking again returns the same rows. New numbers come when the person refreshes the page.
- **Each part of the dashboard stands alone.** Another person may open the dashboard without the permission for one of its data pages. That request is refused with the code `no_permission`. Show in that part one line, "You have no permission for these numbers.", in the language of the dashboard, and let the other parts work.
- For every other code show "These numbers could not be read." in that part: `bad_parameter` (a filter is wrong: fix the file), `too_slow` (ask for a shorter period), `unknown_page` (the name is not a data page), `limit_reached` (the dashboard asked more than 200 times: ask for less), `failed`.
- Count and add up inside the dashboard. A page can hold many thousands of rows: draw totals, not rows.
- Test clients and deleted clients are in the data. The clients page marks them (`isTest`, `deletedAt`). Leave both out unless the user asks for them, and write on the dashboard that they are left out.
- Costs are US dollars. Write the period on the dashboard.

### 3.4 Try the file before you push it

Opened from the disk, the file has no screen around it. `fmData` then answers from `window.FM_SAMPLE_ROWS`, an object with a few invented rows per page name. Put it in the file for this case only:

```html
<script>
// Used only when the file is opened from the disk. Invented rows, to check the layout.
window.FM_SAMPLE_ROWS = { 'PAGE-NAME-FROM-THE-LIST': [ /* five to ten invented rows with the real column names */ ] };
</script>
```

Open the file from the disk in the browser and check that it draws. The sample rows are invented: never copy real rows into the file.

## 4. No personal data

A dashboard is seen by every admin who may open the dashboards tab. Never write into the file a name, a phone number, an email address, an ID number, the text of a message or the name of a file of a client or of an accountant. The data pages hold none of these: they name people by id. Show ids, and do not try to find out who an id is.

### 4.1 A list of clients that opens their conversations

A dashboard can show a list of clients, each by its client id, and lead the person to the conversation with one of them. It cannot link there: a link inside a dashboard opens nothing. It **asks the screen around it** to open the conversation, with the client id and nothing else. The screen opens it in a new tab.

Paste this second script into the file as it is, after the script of section 3:

```html
<script>
// Asks the screen around the dashboard to open the conversation of one client, in a new tab.
// Call it directly inside the click handler of a button: the screen opens a tab only right after a press.
function fmOpenClient(clientId) {
  return new Promise(function (resolve, reject) {
    // Opened from the disk, there is no screen: nothing opens.
    if (window.top === window) {
      resolve(false);
      return;
    }
    var id = 'o' + Math.random().toString(36).slice(2);
    var done = false;
    function finish(run) {
      if (done) return;
      done = true;
      window.removeEventListener('message', onReply);
      clearTimeout(wait);
      run();
    }
    function onReply(event) {
      var reply = event.data;
      if (event.source !== window.top || !reply || reply.type !== 'fm-dashboard-open-client-reply' || reply.id !== id) return;
      finish(function () {
        if (reply.ok) resolve(true);
        else reject({ code: reply.code });
      });
    }
    // A screen that does not know this request never answers: give up, so the row does not wait for ever.
    var wait = setTimeout(function () {
      finish(function () {
        reject({ code: 'failed' });
      });
    }, 3000);
    window.addEventListener('message', onReply);
    window.top.postMessage({ type: 'fm-dashboard-open-client', version: 1, id: id, clientId: clientId }, '*');
  });
}
</script>
```

Use it like this, one button per row:

```js
button.addEventListener('click', function () {
  fmOpenClient(row.id).catch(function (refusal) { /* show one line next to the button */ });
});
```

The rules of this request:

- **Client ids only.** Take the id from a row of a data page. The row of the list shows the id, and no name: the dashboard does not know who the client is, and the reply tells it nothing, not even whether the client exists.
- **A real `<button>` per row, with words that say what it does** ("Open the conversation"). The press moves the person into the account of the accountant of that client, in all his tabs. So never call the helper from a press on something else: a part of a chart, a row, a filter.
- **Call the helper directly in the click handler.** Not after an `await`, not from a timer, not when the dashboard loads. The screen opens a tab only right after a press inside the dashboard, and one press opens one tab.
- **The new tab belongs to the person.** It shows the conversation only to a person who may enter the account of an accountant. Another person sees one line there that says so. The dashboard cannot know which happened.
- For the code `no_press` show "Press the button again." next to the button. For `bad_parameter` the value was not a client id: fix the file. For `failed` the screen did not answer: show "The conversation could not be opened."
- Opened from the disk, the helper opens nothing. Check there only that the list draws.

## 5. Push a new dashboard

**Step 1. Get a push ticket.** In a tab that is on the site (the tab of section 3.1 is fine), run:

```js
(async () => {
  const response = await fetch('/api/admin/dashboards/push-ticket', { method: 'POST', credentials: 'include' });
  const reply = await response.json().catch(() => ({}));
  return JSON.stringify({ status: response.status, ...reply });
})();
```

The reply holds `ticket`, `expiresAt` and `pushAddress`. The ticket works for 10 minutes and only for the requests of this section and the next. Use it in the command line only. Never write it into a file, into the dashboard, into a memory or into your answer to the user.

**Step 2. Send the file.** With `pushAddress` and `ticket` from the reply:

```
curl -sS -X POST "PUSH-ADDRESS" -H "Authorization: Bearer TICKET" -H "Content-Type: text/html; charset=utf-8" --data-binary "@dashboard.html"
```

The reply is JSON with `id`, `name` and `address`.

**Step 3. Tell the user the `address`.** It opens the dashboard. Ask him to open it and look: only there do the real numbers show.

## 6. Change a dashboard that exists

The user gives the address of the dashboard: `https://agent.fiscalmind.app/#/dashboards/DASHBOARD-ID`. The last part is its id. When he gives a name and no address, open a new tab on `https://agent.fiscalmind.app/api/admin/dashboards` and find the `id` by the `name`.

**A user changes only a dashboard he created.** He sees every dashboard, also the ones of other people. In that list each dashboard has `canChange`: `true` means the user may replace it. When it is `false`, another person created the dashboard. Then do not send the replace. Tell the user that only its creator and the owner of the platform can change it, and offer a new dashboard of his own made from a copy: fetch the file (step 2), change it, and push it as a new dashboard (section 5). Push the copy only after he agrees.

1. Get a ticket (section 5, step 1).
2. Fetch the stored file, unless you have the same file on the disk:
   ```
   curl -sS "PUSH-ADDRESS/DASHBOARD-ID" -H "Authorization: Bearer TICKET" -o dashboard.html
   ```
3. Change the file.
4. Send it back:
   ```
   curl -sS -X PUT "PUSH-ADDRESS/DASHBOARD-ID" -H "Authorization: Bearer TICKET" -H "Content-Type: text/html; charset=utf-8" --data-binary "@dashboard.html"
   ```

The dashboard keeps its creator and its creation date. A replace keeps no copy of the old file, so do not replace a dashboard the user did not ask you to change.

This skill does not delete a dashboard. The user deletes one himself, with the delete button on the screen of the dashboard.

## 7. When a request is refused

Every refusal is JSON with a `code`.

- Status `401` on the ticket request: the user is not signed in. Ask him to sign in to the site in Chrome, then ask for the ticket again.
- Status `403` with code `no_permission`: the user may not do this action. A new dashboard, a fetch and a change all need the one permission to create dashboards. Tell him the owner of the platform can give it on his permissions page. Do not try another address.
- Status `403` with code `not_creator`: another person created this dashboard, and the user may change only a dashboard he created. Nothing was changed. Tell him that only its creator and the owner of the platform can change it. Offer to push your changed file as a new dashboard of his own (section 5), and send it only after he agrees. Do not send the replace again and do not try another address.
- Status `401` with code `bad_ticket`: the ticket is missing, mistyped or older than 10 minutes. Get a new one and send again.
- Status `400` with code `no_title`: the file has no `<title>`, an empty one, or one longer than 120 characters. Fix the file and send again.
- Status `400` with code `not_html`: the file was not sent as the body with `Content-Type: text/html`. Use the command as it is written here.
- Status `413` with code `too_large`: the file is larger than 2 MB. Make it smaller: draw with plain SVG in place of a large library.
- Status `404` with code `not_found`: no dashboard has this id. It may have been deleted. Ask the user.

## 8. Rules

- **Change only dashboards.** Send no other request that changes something, on these addresses or on any other address of the site.
- **One file, nothing from the network, no personal data.** Sections 2 and 4.
- **Read once at load, no timer.** Section 3.3.
- **A conversation opens only from a button the person pressed, by a client id.** Section 4.1.
- **Do not invent.** Take page names and column names from the list. When a value is empty in the data, the dashboard says that it is not recorded.
- **Say what you did.** Tell the user the name and the address of the dashboard, which data pages it reads, and the period it shows.
