# Baseline and results

## Production before the change (read 2026-11-29)

Planner calls on `claude-opus-5` that already had the cache mark on the instructions: 32 runs, 50 model turns, average cost $0.347 per run.

| Turns | Runs | Average cost |
| --- | --- | --- |
| 1 | 18 | $0.287 |
| 2 | 10 | $0.378 |
| 3 | 4 | $0.537 |

Among the last 102 planner runs (with and without the instructions mark): 67 had one turn, 31 two, 4 three.

Ten calls for the comparison in task 7.3 (id prefix, UTC time, turns, input tokens, cached tokens, cache-write tokens, cost):

Multi-turn:

- `aed23509` 11-29 17:17 — 3 turns — 167,365 / 90,968 / 45,484 — $0.715
- `e6d707c2` 11-29 12:26 — 2 turns — 134,106 / 90,206 / 0 — $0.331
- `a5797811` 11-29 12:21 — 3 turns — 200,759 / 135,309 / 0 — $0.456
- `8de35096` 11-29 12:16 — 2 turns — 132,747 / 90,206 / 0 — $0.320
- `2473f07c` 11-29 11:59 — 2 turns — 130,527 / 90,206 / 0 — $0.298

Single-turn:

- `7cc17084` 11-29 13:39 — 66,106 / 0 / 45,912 — $0.584 (cold: wrote the instructions)
- `580fed05` 11-29 12:39 — 65,912 / 0 / 45,912 — $0.588 (cold: wrote the instructions)
- `9c86f5dc` 11-29 12:11 — 65,007 / 45,103 / 0 — $0.142
- `ccd4b526` 11-29 11:56 — 63,812 / 45,103 / 0 — $0.135
- `2017ac60` 11-29 09:30 — 63,219 / 45,103 / 0 — $0.130

The example call `a5797811`, per turn: 45,103 tokens read from the cache and about 20,560 / 22,156 / 22,734 tokens at full price.

## Evals, before and after (planner stage, `claude-opus-5`, 50 cases)

Files: `evals/results/planner-caching-before.json`, `evals/results/planner-caching-after.json`.

| | Passed | Input tokens | Cached tokens | Cost |
| --- | --- | --- | --- | --- |
| Before | 37 / 50 | 4,144,699 | 3,033,856 | $9.154 |
| After | 36 / 50 | 4,287,175 | 3,438,443 | $8.253 |

- Turn counts are the same shape: before 24 / 20 / 6 runs with 1 / 2 / 3 turns, after 23 / 20 / 7.
- The same 13 cases fail in both runs: dec_02, dec_07, dec_17, dec_19, dec_25, dec_29, dec_33, dec_34, dec_35, dec_38, dec_42, dec_43, dec_48. They fail on the old code too, so they are not caused by this change.
- Every eval case is its own client, so the cost drop (about 10%) comes from the moving mark alone. The saving from the earlier conversation needs two runs of one client and does not show here.

### The one case that changed: dec_11

- Before: PASS. After: FAIL (`message_includes` — the reply does not name the bank and the fund).
- What the model does when it fails: the two files were rejected because the name is printed in Latin letters. Instead of naming both documents and asking for new ones, it asks the office (`ask_team`) whether a Latin spelling is acceptable, and tells the client it is checking.
- The case has no files section and no drafts. What changed for it is only the position of the thread: messages 1–3 now open the input and message 4 closes it.
- Repeats: old code 2 passes in 5 runs (it fails the same way, and once on a forbidden word). New code 0 passes in 5 runs.
- Reading: the case was unstable before this change (it is also noted as failing before, in the real-estate second-hand change). Five runs each cannot prove that the new order made it worse, and they cannot rule it out. Not fixed in this change; the fix belongs to the rule for a rejected file with a name in another spelling, which is the same in both versions of the prompt.

## Real check against Anthropic (eval case dec_49, two runs one after the other)

Marks sent: instructions, the end of the earlier conversation (block 4), the end of the newest message.

| Run | Turn | Full price | Read from cache | Written to cache |
| --- | --- | --- | --- | --- |
| 1 | 1 | 2 | 0 | 49,206 |
| 1 | 2 | 2 | 49,206 | 215 |
| 2 | 1 | 2 | 49,206 | 0 |
| 2 | 2 | 2 | 49,206 | 156 |

- Turn 2 reads everything turn 1 sent and writes only what turn 1 added.
- The second run reads the whole input of the first one, because nothing changed between them.
- Cost: $0.346 for the first (cold) run, $0.062 for the second. The same case cost $0.089 in the "before" run with warm instructions.

## Open

- Task 7.3: cost per run in production after 100 runs, against the table at the top.
