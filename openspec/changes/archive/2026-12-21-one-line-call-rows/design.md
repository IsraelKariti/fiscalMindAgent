## Context

`CallList` in `AdminCompare.tsx` renders one `<section class="card compare-call-card">` per call: a top button (name, date, preview) and one button per answer. The data comes from `GET /api/admin/llm-call-checks/calls` (`GradedCall`: `clientName`, `callCreatedAt`, `preview`, `openRunId`, `answers[]` with `model`, `kind`, `grade`, `failedChecks`). `GradeDot` already draws a small dot in the color of a grade.

## Goals / Non-Goals

**Goals:** one line per call; the same value at the same horizontal place in every row; the grades still visible at a glance.

**Non-Goals:** no server change; no sorting, search or filter; no click target per answer in the list.

## Decisions

**D1. One grid for the whole list, rows as subgrids.** `.compare-saved-list` becomes `display: grid; grid-template-columns: max-content minmax(0, 1fr) max-content max-content` (name, text, dots, time). Each row is one `<button class="compare-call-row">` with `grid-column: 1 / -1; grid-template-columns: subgrid`. The columns then take the width of their widest value over all rows, so the values line up without fixed widths. The name is capped (`max-width: 16rem`) and cut with an ellipsis; the text is `white-space: nowrap; overflow: hidden; text-overflow: ellipsis`. In the right-to-left screen the first column is on the right, so the order name → text → dots → time puts the time on the left. Alternative: fixed column widths per row — rejected, long names would be cut for no reason and short ones would leave holes.

**D2. A dot per answer in place of a line per answer.** The dots column holds one `GradeDot` per answer, in the order the route returns them. Each dot has a `title` built from the model's display name, the kind mark, the grade text and the failed check names. The row keeps no line per answer, so the list no longer opens one answer directly; the row opens the call on its newest run and the inner screen picks the answer. Alternative: no grade at all in the row — rejected, the main screen would lose the only place where the admin sees which calls have a failed or waiting answer.

**D3. The time.** The existing `formatTimestamp` of the call's date, without the word before it, in tabular digits so the times line up.

## Risks / Trade-offs

- Dots are small and their detail is on hover only → accepted: the detail is one click away on the inner screen, and the score cards give the totals.
- On a narrow window the text column shrinks first; under 700px the dots and the time stay and the text may show only a few words.
