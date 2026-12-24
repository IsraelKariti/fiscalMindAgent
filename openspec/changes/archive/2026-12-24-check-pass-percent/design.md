## Context

`ScoreCard` in `web/src/components/admin/AdminCompare.tsx` writes each check row as a button with the check's name and "N of M". The scores route (`GET /api/admin/llm-call-checks/models`) already sends `key`, `kind`, `name`, `passed` and `decided` per check. A check of `ANSWER_CHECKS` has `nameHe` and `questionHe`; `questionHe` is one formal sentence and says nothing about when the check does not apply, which is why the totals of the rows differ.

## Goals / Non-Goals

**Goals:**
- A percent on every check row, so two cards with different totals can be compared.
- The admin can tell a code check from a judge check, and can read what a check means, without leaving the main screen.

**Non-Goals:**
- Changing the checks screen or the inner screen.
- Changing a check's question, rule or result. `ANSWER_CHECKS_VERSION` stays 1.

## Decisions

**D1 — The percent is computed in the screen.** `Math.round(passed / decided * 100)`, written after the count in a left-to-right span, as the card's head does. A row exists only when `decided` is above zero.

**D2 — A failed row never says 100%.** 225 of 226 rounds to 100, and a red row that says 100% reads as an error. When at least one answer failed and the rounding gives 100, the row says 99%.

**D3 — The explanation is a new field of the check list.** `explainHe` on every entry of `ANSWER_CHECKS`: one or two short sentences in simple Hebrew — what the check looks at, then when it does not apply. The scores route sends it as `explain`. It lives next to `questionHe` so a new check cannot be added without it (the type requires it, and a test checks that no explanation is empty). Alternative: reuse `questionHe` — rejected, it does not say when a check does not apply.

**D4 — The explanation is an in-page tooltip.** A `role="tooltip"` element inside the row, hidden by default and shown by CSS on hover and on keyboard focus of the row's button, tied to the button with `aria-describedby`. Its first line says the kind ("בדיקת קוד" / "בדיקת מודל"), then the explanation. No browser dialog and no `title` attribute, whose delay and look the app does not control. Alternative: a general tooltip component — rejected, nothing else needs one now.

**D5 — The kind is an emoji before the name.** ⚙️ for `code`, 🤖 for `judge`, in a `role="img"` span whose accessible name is the kind in Hebrew. The emoji column has a fixed width so the names stay aligned.

## Risks / Trade-offs

- The row is longer → the percent and the emoji are short; the browser check confirms the row stays on one line.
- A tooltip near the edge of the card could be cut → it opens under the row, as wide as the row.
