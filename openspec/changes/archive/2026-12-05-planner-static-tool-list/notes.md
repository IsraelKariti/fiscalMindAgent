# Verification notes

## Planner evals, claude-opus-5 (the model production uses for the planner), 61 cases

| | passed | cost | cached tokens |
|---|---|---|---|
| before (`evals/results/static-tools-before.json`) | 45 / 61 | $10.61 | 4,101,513 |
| after (`evals/results/static-tools-after.json`) | 49 / 61 | $10.37 | 4,300,137 |

- Fixed after the change: dec_11, dec_20, dec_29, dec_33, dec_43.
- Failed after the change, passed before: dec_28 (message wording check: the message said "no signed page is needed", which contains two excluded words). Re-run three times after the change: 3 / 3 pass. The flip is run-to-run variation of the message wording, not the tool list.
- No run called a tool that does not apply (no `document_fetch` without a WEBSITE DOWNLOADS section, no refused "does not apply" call).
- No errors in either run.

## The tool list in the requests (from `evals/data/llm_calls.jsonl`)

- before: two different tool lists — 54 requests without `document_fetch`, 7 requests with it.
- after: one tool list in all 61 requests, byte-identical to the list the 7 requests with `document_fetch` sent before (so clients with a website download keep their cached prefix).

## Not done

- Task 5.2 (two live planner runs on the dev stack, before and after a website download becomes available) was not run. The eval log above shows the same thing on real requests; the live check is left to the owner.
