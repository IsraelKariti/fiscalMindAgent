## 1. One line per call

- [x] 1.1 `AdminCompare.tsx`: `CallList` renders one `button.compare-call-row` per call (name, first words, a `GradeDot` per answer with its hover text, time); remove the card top and the lines per answer. `i18n.tsx`: the hover text of a dot.
- [x] 1.2 `styles.css`: the list grid and the subgrid row (design D1); remove the styles of the old card.
- [x] 1.3 Browser check on local test rows: every row is one line; names, texts and times line up across rows; a long text is cut; dot colors and hover texts; a click opens the newest run; a narrow window. Delete the test rows and cookie files after.
- [x] 1.4 Update `docs/agents.md`; run `npx tsc -p web --noEmit`, `npm run typecheck` and `npm test`; commit per the Git workflow.
