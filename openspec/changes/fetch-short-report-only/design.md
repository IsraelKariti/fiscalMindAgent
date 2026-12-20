## Context

See proposal.md for the motivation. The current state, read from the code:

- Each fund site has its own runner in `src/browserRunner/` with a pure row-selection function and a test for it.
- `meitav.ts` · `selectMeitavRows` keeps every row titled "דוח שנתי …" of the year, so it keeps both "מפורט" and "מקוצר".
- `migdal.ts` · `MIGDAL_ROUNDS` holds four searches: report type "דוח שנתי" (full) and "דוח שנתי מקוצר" (short), each for two products. The full report's title has no marking word ("דוח שנתי לעמית- מקפת אישית - לשנת 2024"); only the site's report-type filter tells it apart.
- `phoenix.ts` · `selectPhoenixRows` keeps every row of the year that is not quarterly. Seen detailed names: "דוח מפורט לשנת <year>" (pension), "דוח שנתי מלא <year>" (study fund).
- `harel.ts` · `fetchSectorRound` downloads every row the filters list. Seen report types: "דוחות תקופתיים", "דוח תקופתי מקוצר", "אישור מס דוח שנתי מקוצר". No row holds the word "מפורט".
- `altshulerShaham.ts` and `menora.ts` already ask their site for the short report type only.
- Each runner ends with the "no documents on the site" outcome when its list of downloaded files is empty. This stays as is and covers the new "only detailed reports exist" case with no new code path.
- The worker's mock client (`documentFetch/fetchClient.ts`) returns invented deliveries per site, including detailed titles.

## Goals / Non-Goals

**Goals:**

- No detailed report is downloaded from any fund site.
- The check is a pure function per site, covered by the site's existing selection test.
- A report whose name is worded in an unknown way is still downloaded (the owner's earlier rule: a differently worded title must not be dropped).

**Non-Goals:**

- No fallback to the detailed report when the short one is missing.
- No removal of detailed reports already stored for existing clients.
- No change to how a file sent by the client is read or checked.
- No new trace step for a skipped row. The skip is written to the runner log only.
- No change to Altshuler Shaham, Menora Mivtachim or the tax authority download.

## Decisions

**1. One shared name check, used by Meitav, Phoenix and Harel.**
A new pure function in `src/browserRunner/` answers "is this the name of a detailed report?". It is true when the text holds "מפורט" or "מלא" as a whole word. A whole word means the letters before and after it are not Hebrew letters, so "מלאי" or "מלאה" do not match.
Alternative considered: a check per site with its own word list. Rejected: the three sites use the same two words, and one function gives one test and one place to add a word.

**2. Skip by the detailed words, not keep by the word "מקוצר".**
The sites name the wanted documents in many ways ("אישור מס ביטוח חיים מקוצר", "דוח תקופתי מקוצר", "דוח שנתי מקוצר ואישור מס"). A rule that keeps only names holding "מקוצר" would drop a wanted document the day a site words it differently, and the client would be asked to upload it by hand. A rule that skips only the known detailed words fails in the safe direction: an unknown name is downloaded, as today.
Alternative considered: keep only "מקוצר". Rejected for the reason above.

**3. Migdal: remove the two full-report searches.**
The full report's title has no word to match, so the name check cannot work there. The site's own report-type filter already separates the two, so the fix is to stop searching the type "דוח שנתי". `MIGDAL_ROUNDS` goes from four entries to two. This also saves two searches per login.

**4. Harel: skip the exact report type "דוחות תקופתיים", plus the shared name check.**
Harel's full report carries none of the detailed words. The row's report-type cell is compared, with whitespace collapsed, to the exact text "דוחות תקופתיים". The shared name check is also applied, in case Harel adds a row named "מפורט". The check sits before the file is requested, so a skipped row costs no download. The product read of the "גמל והשתלמות" group then works on the downloaded files only, with no code change in it.
This rests on one assumption: "דוחות תקופתיים" is Harel's detailed annual report. It comes from the three row names seen live on account 167211295, where the other two are the short report and the tax certificate. The owner confirms it before implementation (see Open Questions).
Alternative considered: leave Harel as is. Rejected: the owner asked for all funds.

**5. No new outcome for "only the detailed report exists".**
The existing "no documents on the site" outcome is used. The client then gets the existing no-documents message and the agent asks for the document by hand. A separate outcome and message would need new texts in every provider for a case not yet seen.

**6. The mock client mirrors the rule.**
The mock deliveries of Meitav, Migdal and Phoenix return short reports only, so a local run shows the same number of files as production will.

**7. Descriptions.**
The Migdal and Meitav document descriptions the agent reads change to name the short annual report only. The Harel and Phoenix descriptions ("דוח שנתי ואישורי מס …") name no detailed report and stay.

## Risks / Trade-offs

- [A site renames its short report to a name holding "מלא" or "מפורט"] → The row is skipped and the client is asked by hand. The skip is logged with the row name, so the cause is visible in the runner log. The words are whole-word matched to keep this unlikely.
- [A fund issues only a detailed report for some year] → Nothing is downloaded for that product. This is the owner's choice: the detailed report does not satisfy the item anyway.
- [The Harel assumption is wrong] → A useful Harel file would be skipped. Mitigation: the owner confirms the name before implementation, and the live check in the tasks reads the Harel list once after deploy.
- [Deliveries get smaller] → Texts that list titles "when more than one file was fetched" now show the single-file wording more often. No code change; the wording already handles one file.

## Migration Plan

- No migration and no env var.
- The runner's HTTP contract is unchanged, so `RUNNER_PROTOCOL_VERSION` stays. The normal deploy rebuilds the runner image.
- Rollback: revert the commit and deploy.

## Open Questions

- Harel: is "דוחות תקופתיים" the detailed report? The plan assumes yes. If the owner says no, decision 4 and the `harel-fetch` delta are removed with `/opsx:update` and nothing else changes.
