## Context

The halves of the inner screen are one CSS grid of four shared rows (top, answer, check results, tokens); each half is a subgrid over them, so the same parts start on one line. Inside the third row each half lays out its own cards as a column, so single cards do not line up. `AnswerChecksPart` decides per half which checks get a card and holds its own "show all" state.

## Goals / Non-Goals

**Goals:** the two cards of one check start on one line; both halves show cards for the same checks; one "show all" control.

**Non-Goals:** no change to grades, scores, routes or the saved results; no card that holds both answers; no change to the main screen or the checks screen of a model.

## Decisions

**D1. The check part becomes rows of the shared grid.** The grid of the halves gets one row per line of the check part instead of one row for the whole part: the line of the judge, one row per shown check, the line of the other checks. The number of rows comes from the screen as a CSS variable on `.compare-halves` (`--check-rows`), used in `grid-template-rows` and in the span of each half. Each half's check part is a nested subgrid over those rows and renders exactly one cell per row, so the cells of the two halves share row heights. Alternative: measure heights in script and set `min-height` — rejected, it needs a resize observer and lags on reflow.

**D2. One shared list of shown checks.** `LoadedCall` computes the list once from both results: the checks of `ANSWER_CHECKS` order (the order of the saved `results`) that need a card in either answer (failed, undecided, or a review mark), or all of them when "show all" is on. Each half renders a card for each of them with its own result; a half with no result (waits, or load failed) renders its note in the first row and empty cells after it. The "show all" state moves up to `LoadedCall`, and the control sits in the line of the other checks of both halves; it starts again when another run is shown.

**D3. Narrow window.** The media query already drops the shared rows and stacks the halves; the nested subgrid then falls back to its own rows, so each half shows its cells one under the other.

## Risks / Trade-offs

- A check that passed on one side now shows a card there (because the other side failed it) → more cards, but this is the side-by-side reading the admin asked for.
- An older browser without `subgrid` shows the cards unaligned, as today → accepted, the admin uses a current Chrome.
