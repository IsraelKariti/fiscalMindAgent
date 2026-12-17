## Context

- `answersView()` (`src/agents/annualReport/answersView.ts`) already gives the due questions in order, in the client's words, with options, free text, quote, source and date. `GET /clients/:id/answers` (`declarationOfCapital/router.ts`) serves it with the access rule we need.
- The web and worker image is `node:22-alpine` without a browser. The browser lives in another container that is started per document fetch.
- `pdf-lib` is in use for cutting files. It draws text with any font, but it does not order mixed Hebrew and English text.
- The build copies only `.md` files beside the compiled code (`scripts/copyPromptAssets.mjs`).
- A prototype was built outside the repository with the approach below, on the owner's test client and on a hard case (seven options, long mixed text, no approval). `sample.pdf` is its output. The order of mixed text and the brackets are correct in it.

## Goals / Non-Goals

**Goals:**
- One function that returns the bytes of the file, with no request and no database in it, so the later monday upload calls the same function.
- A page that looks like `sample.pdf`.

**Non-Goals:**
- A general PDF or template engine.
- Tagged PDF for screen readers. The tab itself is the accessible view.

## Decisions

### 1. Draw with `pdf-lib`, not with a browser
`pdf-lib` + `@pdf-lib/fontkit` (reads the font) + `bidi-js` (order of mixed text). All three are plain JavaScript, so the image does not change, and a file takes well under a second.
Alternatives: printing an HTML page with Chromium gives easier layout, but adds hundreds of MB to the web image, or a container start of many seconds per click. `pdfmake` and `pdfkit` do not order Hebrew with English. The browser's own print dialog is not one click, and cannot serve the monday upload.

### 2. Two modules
- `src/pdf/rtlText.ts`: the runs of one line from left to right, the width of a line, the wrapping. Rules found in the prototype: split by direction level, mirror the brackets of right-to-left runs, let the font reverse a run that holds Hebrew letters, reverse a run of signs only in code. Characters the font lacks are dropped here.
- `src/agents/annualReport/answersPdf.ts`: `buildAnswersPdf(input): Promise<Uint8Array>` draws the page, and `answersPdfName()` gives the file name. The input is plain data: office, client name, ID number, phone, tax year, approval, the time it is made, and the answers view.

### 3. Topics are stored beside the questions
`questions.ts` gets the list of seven topics, each with its question keys. The topics follow the order of the questions, so the order in the file equals the order in the tab. A test fails when a question has no topic or the order differs.
Topics: מצב משפחתי ועבודה; עסק עצמאי; ביטוח לאומי וביטוח חיים; שכר דירה; השקעות, חו"ל ומכירת נכסים; זיכויים ומענקים; הכנסות נוספות והערות.

### 4. "No" is decided from the options, not from the words
`answersView` gets one more field, `negative`: every chosen option is `no` or is marked `none`. The PDF prints it plain and prints everything else in a filled shape with heavier letters, so the difference does not depend on color.

### 5. The details at the top
- Office: `accountantDisplayName()`, the name the WhatsApp messages use, after the word "משרד".
- ID number: `agent_fields.id_number`, which the kickoff reads from monday, through `normalizeIdNumber`. Not the ID from the website login details: the client page does not show that one either.
- Phone: the client's WhatsApp number, in the local format.
- Tax year: `capitalClientTaxYear()`, as in the tab.

### 6. Changed after the approval
A row's `updated_at` later than `questionnaire_approved_at` gives the note. The task checks that the approval itself does not touch the rows.

### 7. The route
`GET /clients/:id/answers.pdf` beside the JSON route, with the same checks, `Content-Disposition: attachment`, `nosniff` and `Cache-Control: private, no-store`. The button opens it through a tokenized address, as "הורד הכל" does, so it also works inside monday. The file is built whole before the headers are sent, so a failure is a normal error and not a broken file.

### 8. Fonts in the repository
Rubik (the app's own font; SIL Open Font License) in three weights, with its license, in `src/pdf/fonts/`. The copy step of the build takes `.ttf` too. Only the used letters go into each file, so a file is about 20 KB.

## Risks / Trade-offs

- [The build forgets the fonts, so the file works locally and fails on the server] → a task builds and runs the compiled module; the sandbox is checked before production.
- [Hebrew with vowel points, or Arabic letters, may look slightly wrong] → the text stays readable and nothing fails; such answers are rare.
- [`@pdf-lib/fontkit` is an old library with few updates] → its version is fixed, and it only reads our own font files, never a file from a client.
- [The file holds an ID number and leaves the system] → this is what the office asked for; same access rule as the tab, no caching, no stored copy.

## Migration Plan

No database change. Deploy as usual; removing the button and the route takes it back.
