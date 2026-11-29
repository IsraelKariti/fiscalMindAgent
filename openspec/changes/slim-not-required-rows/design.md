## Context

`buildDocumentsSection` (`src/agents/declarationOfCapital/prompt.ts`) prints one line per document. Every line gets the stored description (cut at 500 characters). A line also gets "דרישות הסוג: <catalog text>" when the stored description differs from the catalog text of the type. Neither part looks at the status.

The rules the agent follows for a `not_required` document are all in the static instructions (`prompt.md`): do not ask for it, reopen it on a client correction, calm the client about contents insurance and about a prior declaration made in our office, list it in the final summary. None of these rules reads the row's description.

## Goals / Non-Goals

**Goals:**
- A `not_required` row costs one short line in the query.

**Non-Goals:**
- No change to `unresolved`, `pending`, `claimed`, `collected`, `approved` or `stated` rows.
- No fix for the repeated real estate paragraph (it prints once per paper of the same property). That is a separate change.
- No change to stored descriptions in the database.

## Decisions

**Skip by status inside `buildDocumentsSection`.** One check at the top of the per-row code: for `not_required`, return the short line (id, name, status) and skip every extra. Alternative considered: filter each extra separately. Rejected, because every other extra (paper, discovery question, proven facts, company unknown, stated cost, failed verification) already applies only to other statuses, so one early return says the same thing with less code.

**Keep the row, drop only the text.** Removing the row would break two things: `set_required` needs the row id to reopen it, and the final summary lists these rows by name. Alternative considered: one compact line that lists all `not_required` names without ids. Rejected because the reopen needs the id.

**Tell the model.** `prompt.md` says every row has a name, a description and a status. Add that a `not_required` row shows the name and the status only, so the model does not treat the missing description as a fault.

## Risks / Trade-offs

- [In the turn where the agent reopens a document, it does not see the accepted forms of that type, so the first request may be less exact] → The new `pending` item carries the full text from the next query on. The planner evals show whether a reopen case changes.
- [The agent may be slower to see that a new client remark belongs to a `not_required` type, since only the name hints at it] → The catalog names are descriptive ("אישור יתרת קרן השתלמות", "פוליסת ביטוח תכולה"). Checked by running the planner evals before and after.
- [The system prompt text changes by one sentence, so the cached prefix is rebuilt once] → One-time cost on the first call after deploy.
