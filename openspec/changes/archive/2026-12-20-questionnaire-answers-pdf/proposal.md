## Why

The office wants the client's questionnaire as a file it can attach to the annual report's documents (section 6 of "אפיון שאלון וואטסאפ לסוכן דוחות שנתיים - שלב א'", December 2026). Today the answers are only on the screen, in the tab "תשובות הלקוח". The document prefers an upload to monday and accepts a download from our system; this change is the download.

## What Changes

- A button "הורדת PDF" in the header of the answers tab. One click downloads the client's questionnaire as a PDF file.
- The file is a designed A4 document in Hebrew, right to left, ready to print. `sample.pdf` in this folder shows it, with made-up personal details.
  - At the top: the office's name, the tax year, the client's name, ID number and phone number, and the date of the client's approval.
  - Then every question the client was asked, with its answer, in seven topics. A "yes" or a chosen option stands out; a "no" is plain.
  - Free text is printed in full. When the agent read the answer from the client's text, the client's own words are printed under it, so a correction the client asked for is visible.
- The button works before the approval too. Then the file says clearly that it is a draft.
- An answer that changed after the approval is marked with the date of the change.
- The file is made at the click from the stored answers. Nothing is stored, and no AI call is made.

Not in this change:

- The upload of the file to the client's monday item. It is the next step and can use the same file.
- The office's logo. The system holds no office logo, only the agent's WhatsApp picture.
- A PDF for the capital declaration agent, whose questionnaire is a monday form.

## Capabilities

### New Capabilities
- `questionnaire-pdf`: the PDF file of a client's questionnaire: what it holds, how it looks, and who may download it.

### Modified Capabilities
- `client-answers-tab`: the header of the tab gets the download button.

## Impact

- Code: a new module that draws the file, one new read route beside `GET /clients/:id/answers`, the answers tab in `web/`, and the build step that copies non-code files.
- Dependencies: two small libraries (a font reader for `pdf-lib`, which is already used, and a text-direction library) and the Rubik font files, all with free licenses.
- Database, AI prompts, WhatsApp, the Docker image's base: no change.
- Depends on the change `annual-report-questionnaire` (built, not archived yet). That one is archived first.
