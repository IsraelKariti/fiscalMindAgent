## Context

`GET /api/admin/llm-call-checks/request/:callId/:turn?part=instructions|input` returns the stored request of a turn as plain text. A judge (a Claude Code subagent) opens the address in a Chrome tab and reads it with the extension's `get_page_text`, whose default limit is 50,000 characters. Judges raised the limit and read inputs up to about 65,000 characters; three inputs of about 70,000 characters were cut. Reading the rest with a script in the page was blocked by the extension's output filter. The judge's context window is not the limit; the reading tool is.

## Goals / Non-Goals

**Goals:**
- A judge can read a request of any length, completely, with the reading tool at its default limit.
- A judge knows how many pages there are and cannot mistake a part for the whole.

**Non-Goals:**
- Shortening or summarising the request. The judge must read exactly what the model was given.
- Changing the answer route, the checks, the screens or the stored data.

## Decisions

**D1 — Pages are an optional query parameter of the same route.** `page=N` (a whole number from 1) returns page N. Without `page` the route returns the whole text, as today, so nothing that reads it now changes. Alternative: a new route — rejected, it is the same text.

**D2 — A page is at most 40,000 characters.** This is under the reading tool's default of 50,000, with room for the header line and the tool's own lines. The cut is made after the last line break inside the page when there is one in its second half, otherwise at 40,000 characters, and never between the two halves of one character (a surrogate pair). The pages joined together equal the whole text, so a quote that a judge copies from a page is found in the request by the write route exactly as today.

**D3 — The first line of a page names it.** A paged answer is `PAGE N OF M`, an empty line, then the page's text. The judge reads page 1, learns M, and reads the rest. `page` that is not a whole number from 1 answers 400; `page` above M answers 404 with the number of pages in the error text.

**D4 — The brief always reads by pages.** The skill's brief gives the two request addresses with `&page=1` and tells the judge to read every page up to M and to stop with a refusal, writing nothing, when a page cannot be read. One way of reading for short and long requests keeps the brief simple.

## Risks / Trade-offs

- A request of about 70,000 characters costs three reads instead of one → only long requests pay; most inputs fit one or two pages.
- A judge may skip a page → the header says `OF M`, and the brief says a missing page means no judgment.
