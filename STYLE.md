# STYLE.md — how to write in my Notion

Read this file before you create or edit any Notion page. These rules are the
user's taste. Follow them even when another layout or wording looks easier.

## 0. Page template: answer first

Every content page (an accounting group, a document type, an LLM call, a
code gate) has this shape, top to bottom. Sample: Accounting → Form 106.

1. **The answer**, one sentence, as a quote block (`> ...`). It says what is
   decided. A reader who reads only this line knows the rule.
2. **Four tiles** in one `<columns>` row: small callouts that answer the
   questions a reader always has. Each tile is a `<callout color="gray_bg">`
   with a `####` label in gray and one bold value under it. Default labels
   for a document page: "Needed?", "How many", "Who sends it", "Status".
   Pick other labels when the page needs them, but always four, always
   short. The "Status" tile is `yellow_bg` when the accountant has not
   confirmed the rule yet, `gray_bg` when confirmed.
3. **Tabs** (`<tabs>`), so the page never scrolls far. Fixed tab names and
   order: "Rules", then any extra topic tabs ("Where it comes from",
   "The papers"), then "Open questions", then "For developers". Each tab
   has an emoji icon. Leave out a tab that would be empty. An Accounting
   group page (Real estate, Funds, ...) uses the extra tabs "The decision"
   (the chart plus a "Words in the chart" card) and "The types" (one card
   per document type, linking to its extraction page). An LLM call page
   uses the extra tabs "Input and output" (cards "Input", "Output",
   "Schema") and "Code gates" (one card per gate, as on the hub page);
   "4. Document extraction" splits the first one into "The prompt" and
   "The answer" and adds "The types". The user prefers this tabbed card
   layout over plain headings and bullets (2026-10-11).
4. **No "For developers" toggle** at the end of the page any more: the
   developer content lives in the last tab, as cards.

### Cards separate the paragraphs

Inside a tab, every topic is one card (a `<callout>` with an emoji icon and
`gray_bg`). The card starts with a `###` title, then two or three short
sentences. Never two bare paragraphs in a row: a new topic is a new card.
Two short cards may sit side by side in `<columns>`.

### H4 is the small label

Use `####` (heading 4, gray) for a small label inside a card or a tile:
the tile label ("Needed?"), a sub-label inside a card ("Not confirmed
yet", "Example", "Exception"). Never use `####` as a section heading on the
page itself; sections are tabs, topics are `###` cards.

### Open questions are to-dos

"To confirm with the accountant" is never bold text inside a sentence. It
is one to-do line (`- [ ]`), written as a full question. All questions of
the Accounting pages live on one page, Accounting → "Open Questions": one
card per source page (title = link to that page), the to-dos inside. The
source page keeps a short "Open questions" tab with one line that links to
that page. The card that depends on the answer gets a gray `####` label
"Not confirmed yet" that points to the Open Questions page, and the page's
"Status" tile turns `yellow_bg`. When the accountant answers, tick the
to-do and write the answer under it.

## 1. Cards, not table rows

Never show a list of items as a table. Show each item as a **card**.

- One card = one item (what would have been one table row).
- A card has a **big title** and **small inner data**.
- Use a table only when the user asks for one by name.
- A plain list of one-line points (rules, steps, word meanings) stays a bullet
  list. Cards are for items that have several fields.

### How to build a card

A card is a `<callout>` block. Notion has no real "card" block in page content,
so this is the closest match.

- First line inside the callout: a heading. This is the big title. `##` on
  a hub page (cards that link to child pages), `###` inside a tab (rule 0).
- Under it: the data, as short `**Label:** value` lines in gray. Keep each
  line to a few words. No long sentences inside a card.
- Give each card an emoji icon that fits the item.
- Use a soft background color (`gray_bg` by default). Use one color for all
  cards in the same group.

```
<callout icon="🛡️" color="gray_bg">
	## Injection screen
	**Purpose:** `injection_detection_llm` {color="gray"}
	**Temperature:** 0 {color="gray"}
	**Gate:** `validate_injection_scan` {color="gray"}
</callout>
```

### How to lay cards out

- Put cards side by side with `<columns>`, two cards per row. Use three per
  row only when every card is very short.
- An odd last card sits alone in the left column.
- Cards that have an order (the sections of a query, the steps of a
  process, a numbered list) are never side by side. Stack them purely
  vertically, one card per row, in that order (2026-12-05). Side by side
  is only for cards with no order between them.
- When a card is about a child page, make the title a link to that page
  (`<mention-page>`), so the card is clickable.

```
<columns>
	<column>
		<callout icon="🛡️" color="gray_bg">
			## Card one
			**Label:** value {color="gray"}
		</callout>
	</column>
	<column>
		<callout icon="📝" color="gray_bg">
			## Card two
			**Label:** value {color="gray"}
		</callout>
	</column>
</columns>
```

### Items that live in a Notion database

When the items are database rows, do not show the table view. Create or switch
to a **gallery view** (Notion's own card view): large title, and only a few
small properties visible on the card.

## 2. Simple English

The reader is not a native English speaker and knows basic English. Every page
must be clear to that reader.

### Sentences

- Short sentences. One idea per sentence. Aim for 15 words or less.
- Use the present tense and the active voice: "The code checks the answer",
  not "The answer is then validated".
- Say who does the action: "the model", "the code", "the client", "the
  accountant".
- No idioms, no slang, no metaphors, no jokes. Write the literal meaning.
- Prefer one simple verb over a verb with a small word after it: "remove",
  not "get rid of"; "continue", not "carry on".
- Do not use "it" or "this" when the reader could be unsure what it points
  to. Repeat the noun.

### Words

- Use common words. Examples:
  - "check" — not "validate", "verify", "assert"
  - "word for word" — not "verbatim"
  - "answer" — not "verdict", "response", "output" (in running text)
  - "proof" or "quote" — not "evidence" (in running text)
  - "block" — not "quarantine", "suppress"
  - "from outside, not trusted" — not "untrusted", "hostile"
  - "use" — not "utilize", "leverage"
  - "needed" — not "required" (in running text)
  - "item" — not "instance" (in running text)
- Use the same word for the same thing on every page. Do not change words for
  variety. Fixed terms: **LLM call**, **code gate**, **checklist**, **the
  model**, **the client**, **the accountant**.
- Name an LLM call or a code gate only by its page title, as a page link
  (`<mention-page>`), so the reader sees the full name and can click it.
  Example: "3. File classification", "verify_extraction". Never "LLM call
  3", "the classifier", "the extraction LLM", "the gate".
- When a technical word is needed, explain it in a few words the first time
  it appears on the page. Example: "schema (the fixed shape of the answer)".
- A top page of a hierarchy has a short "Words used in these pages" list.

### Code names

- Names from the code stay exactly as they are, in backticks: `evidence`,
  `not_required`, `validateInjectionScan`. Never translate or simplify a code
  name.
- When a code name is a hard word, add the simple meaning once:
  "`attestation` (the client's final confirmation)".
- Code blocks (schemas, types) stay as code. Write their comments in simple
  English too.

### Technical pointers go in the last tab

Code names, file paths, function names and the temperature never open a
page. They live in the "For developers" tab (rule 0), as cards with plain
labels ("File with the code", "Name of this call in the trace and the
logs", "Randomness (temperature)"). The top of the page starts with the
answer in plain words.

### Prompt slots (placeholders)

When a page shows a prompt with slots like `{{expected_name}}`, never list
the slot names alone. Say first what the prompt is: a fixed text in the code
with empty slots that the code fills before each call. Then one card per
slot with: the slot name, where the value comes from, what it says (with a
real example), and when the slot is filled or left empty.

### Shape of the page

- The page follows rule 0: answer, four tiles, tabs, cards.
- Inside a tab, short cards with clear `###` titles: "What it does", "When
  it runs", "Input", "Output", "Schema".
- Prefer a short bullet list over a long paragraph.
- Do not repeat the same information in two places on one page.

## 3. Diagrams

The text inside a diagram must be easy to read without zooming.

- When a page describes a decision with branches (for example: which
  documents are needed depends on a condition), add a flow chart next to
  the text. The user finds a chart simpler to understand than prose.
- A thing that is *not* accepted can appear in the chart as a red node with
  a dotted edge labelled "never replaces".

### A flow chart shows actions and decisions, nothing else

- **The chart starts with an event**, the thing that sets the process
  off: "The client writes on WhatsApp", "The timer fires". Never start
  with an internal step; the reader must see what triggered it. The
  event is a box with its actor (the client, the code).
- **A planned step that is not built yet** is drawn with a dashed border,
  and its line under the chart says "Planned, not built yet" with the
  change name. The legend has one entry for the dashed style.
- **Every box is one action**, in time order from top to bottom. Write it
  as "who does what": "The code builds the prompt", "The model reads the
  data", "The accountant gets an email". The actor is always one of: the
  code, the model, the client, the accountant, or a page title such as
  "5. Conversation planner".
- **Never a box for a thing** (data, a file, a table, a list, an item). A
  diagram made of nouns tells the reader nothing. If a thing matters, say
  it inside the action: "The code reads the type of the item".
- **A decision is a diamond** with one plain question a human can answer:
  "All checks passed?", "Can the code check this file?". Its arrows carry
  only the answer: "Yes" / "No" (or a short answer such as "Third time").
  No other text on any arrow.
- **Every box and diamond carries the function that runs it** as its
  last line, in small monospace text under the Hebrew line: for example
  `documentTypeRules`. Only the function name goes in the shape; the file
  name goes in the chip under the chart (rule below).
- **No other internal names in the chart**: no slot names, no field names,
  no "user turn" / "system prompt". Put them in the list under the chart.
- **A tool call that starts other steps shows it.** When the code of a
  tool that an LLM call uses runs more steps (another LLM call, a code
  check), the chart has one code box "The code runs the tool `<tool>`",
  and a dashed frame around every step that runs inside that call. The
  frame carries one label: "Inside the planner's `<tool>` call", and that
  the caller waits for the answer. The question before it names the tool:
  "Planner calls the tool `tie_file`?". Here the tool name is allowed in
  the chart. The legend has one entry for the dashed frame.
- **The chart ends in outcomes**: what happens to the document, the client
  or the accountant, in plain words ("The document is approved", "The
  accountant takes over").
- **One process per chart**, 6 to 12 boxes. A chart with more steps is two
  charts. Exception (2026-12-20): the chart of a fixed list of messages
  that the code sends in order ("Questionnaire flow") is one single flow,
  never split into parts, however long it is.
- **A box that sends a fixed message shows the exact Hebrew text** the
  client gets, word for word, read from the code (2026-12-20). Wrap a long
  text over several lines; never shorten it to a topic name. When the text
  differs by a condition (married or not), the box shows both texts with a
  small label over each.
- **Under the chart, one line per box**, starting with the box text, with
  the detail and the links to the pages.
- **Every step line under the chart names the function that runs it**, as
  a small code chip after the detail: `verifyDocument.ts · documentTypeRules`.
  The chip reads "function: file · name". Take the names from
  `docs/pipeline.md` and check they exist in the code. A decision diamond
  names the function that answers it. The boxes themselves stay free of
  code names (rule above).
- Box text is one short sentence, up to 10 words, plus its Hebrew line.
- A process that builds an input (a prompt, a request) is also drawn as
  actions: "The code takes X", "The code adds Y", with a diamond for each
  "only when" condition. The chart ends with the model's answer.
- Every node and every branch label carries the Hebrew term too. A node
  gets the Hebrew on its last line (`<br>` inside the label), for example
  "The document is approved<br>המסמך מאושר". A branch label gets it after
  a middle dot, for example "Second hand · יד שנייה". Plain "Yes" / "No"
  stay English.
- Colors: blue box = the model, gray box = the code, green = good outcome,
  yellow = the document opens again, red = stop / accountant.
- A flow chart does not live inside the Notion page as a mermaid block:
  mermaid charts render huge and unclear there. Build the chart as a
  Claude artifact (an HTML page with an SVG chart and the numbered step
  list under it) and put a link card on the Notion page in its place: a
  `<callout>` with the artifact title as a link ("open the chart") and
  two gray lines: what the chart shows, and that the box numbers match
  the step list on the page. Before creating a new artifact, list the
  existing ones and reuse a matching one.
- The color legend lives only inside the chart artifact. Never repeat
  it as a sentence on the Notion page.
- A chart of a whole process lives on the process page ("File
  handling", "Flow diagram"), never on the page of one LLM call or one
  code gate inside it. The LLM call page gets one line, "Where it sits",
  with a link to the process page and the step number.
- The Notion page never repeats the steps of a chart as a list. The
  step-by-step list (one line per box, with the function chip) lives
  only under the chart in the artifact. On the page, next to the chart
  card, put at most one card with the facts a reader must know without
  opening the chart, for example "How it ends" with one line per
  outcome.
- Name a chart after the whole process it shows, in plain words:
  "Document Processing Flow". Never "check" or "verification": a check
  sounds like one small step, and "verification" is the name of a code
  gate. The heading above the step list on the page uses the same name:
  "Document processing, step by step", with one line that says where the
  process starts and ends.
- Make the text big. In a mermaid diagram (only outside Notion), put
  this line first:
  `%%{init: {'themeVariables': {'fontSize': '26px'}}}%%`
- Number the LLM call nodes like their pages: "1. Injection screen".
- A diagram block shows in **Preview** mode, never in Split or Code mode.
  The Notion API cannot set this mode. So after you create or replace a
  diagram, tell the user: "Set the diagram block to Preview" (block menu →
  Preview). Prefer `update_content` on the code inside an existing diagram
  block, so the block and its mode stay the same.

## 4. Where a topic lives in the hierarchy

- **Accounting rules** (which documents the office needs for a thing the
  client owns or owes, and when one document replaces another) live under
  the root page → **Accounting**. One child page per group of documents
  that depend on each other: Real estate, Funds, Bank accounts, Debts,
  Vehicles, Home contents, Business and investments, Other documents.
- Each Accounting page has the decision as a flow chart (rule 3) and links
  to the per-type pages under "4. Document extraction".
- **Model and code behavior** (prompts, schemas, gates, checks) lives under
  "LLM calls" and "Code gates". Do not put accounting rules there; link to
  the Accounting page instead.
- **Feature pages** (how one feature of the agent behaves end to end, for
  example "Message timing") live under the root page → **Features**. Never
  as a loose child of the root. The Features page is a hub: one card per
  feature (rule 1), and the root page has one "Features" card.
- **The annual report agent** has its own hub under the root page →
  **Annual report agent** (2026-12-18), with one child page per topic:
  questionnaire, documents, messages, planner tools. Every page title starts
  with "Annual report". A new topic of that agent is a new child page there
  and a new card on the hub, never a page under Features or Accounting.
- **Fund company websites** (how a site is built, and the steps the code
  takes to download the reports) live under Features → **Fund websites**
  (2026-12-25): one child page per site, titled "<Site> website". Each page
  has four tiles, one per fund kind (study fund, pension fund, provident
  fund, investment provident fund), with what works today; a tile is
  `yellow_bg` when that fund is not built or was not seen on the site. Tabs:
  "Rules", "The website" (one card per screen, in order), "The steps" (one
  card per step, in order, with a gray "Status:" line: "Built" or "Not built
  yet"; a step that is not built is a `yellow_bg` card), "Open questions",
  "For developers". The hub has one card per site with the same four lines.
  When a site download changes, update its page and its hub card.
  The cards of "The website" tab carry real screenshots of the site
  (2026-12-25): one image under the text of the card, with a caption that
  says what the image shows. The images come from the saved step pictures of
  a real download (admin route `/api/admin/document-fetch/<sessionId>/evidence`),
  or from the screenshots of the site in past conversations (the user asked
  to search them, 2026-12-25).
  How the code picks the file (2026-12-26, the user asked): every site page
  has TWO cards in the "האתר" tab, right after the cards of the reports
  screen (and of its results, on a site page that has such a card), in this
  order. The user asked to keep the two parts apart
  (2026-12-26): never one card for both.
  1. "איך הקוד מסנן את הרשימה" (icon 🔍): how the code gets the list of
     reports on the screen. Every choice the code makes ON THE SITE, in
     order (the tab or section, the report type, the product, the year, the
     search button, the pages of a long list), with the exact text the code
     looks for, and under each choice the screenshot of the screen where it
     is made. A site whose filters the code does not use says so in the
     first sentence, and still lists the filters and their options. The
     card ends when the list is on the screen.
  2. "איך הקוד מחליט אילו קבצים להוריד" (icon 🎯): what the code does with
     the rows of that list. Each check on a row, in order, with the exact
     text; what happens to rows with the same name; which fund kind the
     file is marked as; a screenshot of example rows. It ends with the gray
     label "מה הקוד לא רואה".
  Every bullet of an option list says what the code does with that option,
  the year bullets too: "2025". הקוד בוחר אותה כששנת המס היא 2025. A bullet
  with no note reads as "not chosen" (the user asked, 2026-12-26).
  A fact sits in one of the two cards only. A known fault of reading the
  list (for example a page bar that is read wrong) is a gray line "תקלה
  ידועה" in card 1. The cards of the "האתר" tab are numbered, so the cards
  after these two move one number up.
  The same two cards, without the pictures and without numbers, also sit in
  the "כללים" tab.
  Every list of choices in these cards (report type, section, product, year)
  shows ALL its options as a bullet list, one option per bullet, never a
  sample inside a sentence (2026-12-26, the user asked). The bullet of an
  option the code picks says so in bold. When the exact text of an option is
  not known, the bullet says that the text was not recorded.
  Before the upload, cover every detail of the client (ID number, phone,
  name, email, address, SMS code, account number, balance) with a dark box
  that reads "hidden", cut the site footer off, and look at every covered
  image.
  A site page also shows the downloaded files themselves (2026-12-25, the
  user asked; all six sites have it): one tab per downloaded file, between
  "האתר" and "השלבים", named after the file ("קובץ גמל", "קובץ פנסיה"). Never
  one tab for all the files (the user asked for the split, 2026-12-25). When
  a site gives several files of the same kind (one short report per account
  or per fund), they share one tab named after the kind ("השתלמות: דוח
  מקוצר", "פנסיה: דוח מפורט"): the map shows every file ("קובץ א", "קובץ
  ב"), and the part cards show one file. A yellow card whose file was filed
  correctly has the ✅ icon; ⚠️ is for a wrong or unexpected result. A file
  tab
  opens with one card that says which place on the site gives the file, how
  many pages it has, its parts and its fund kinds. Then: one "map" card (a
  gray line per page: page
  number, annual report or tax certificate, fund kind; and one map picture of
  all the pages, each page with a coloured label per fund kind; in the map
  picture an annual report page has a solid frame and a tax certificate page
  has a dashed frame of the same colour, with a one-line legend under the
  pages — the user asked, 2026-12-25), and one card
  per part in page order (the exact Hebrew title printed on the page, what
  the page holds, a picture of the real page). Card icons carry the colour of
  the fund kind: 🟦 study fund, 🟪 investment provident fund, 🟧 provident
  fund, 🟩 pension fund. The tab ends with a card on how to tell the parts
  apart and a `yellow_bg` card on what the app does with the file today. The
  page pictures come from the real PDF of a real download; the name, ID
  number, account numbers, employer, agent, every amount, the QR code and
  the mailing code on the page margin are covered the same way.
  The hub and all six site pages are written in Hebrew (2026-12-25, the user
  asked): hub title "אתרי הקופות", page titles "אתר אלטשולר שחם", "אתר הראל",
  "אתר הפניקס", "אתר מגדל", "אתר מיטב", "אתר מנורה מבטחים". The same layout,
  tabs "כללים", "האתר", "השלבים", "שאלות פתוחות", "למפתחים", tiles "קרן
  השתלמות", "קרן פנסיה", "קופת גמל", "קופת גמל להשקעה", status line "סטטוס:
  נבנה" or "סטטוס: עדיין לא נבנה", hub words "נבנה", "לא נצפה", "לא נבנה".
  Simple Hebrew, short sentences. Code names, file names and addresses stay
  as they are. Keep these pages in Hebrew on every later edit.
  A topic that covers all the sites (2026-12-25, the user asked) is one more
  child page of the hub, in Hebrew, with the shape of rule 0. Its card sits
  alone at the top of the hub, above the site cards, as a `yellow_bg` card
  with the page link as title and one gray line per main point. First such
  page: "האתגרים בהורדת מסמכים מאתרי הקופות" (two pension funds at one
  company; where the paragraph "אישור מס להצהרת הון" sits on each site). It
  states only what was seen in real downloaded files, with no client detail.
  A page the user fills in by hand (2026-12-26, the user asked for "a table
  that I can fill") is the one place for a plain table: one row per site,
  the site name as a link to its page, short column titles that say what to
  write, and empty cells. A value Claude already knows is written in the
  cell with "(לאשר)" after it. A short card above the table says how to fill
  it. The page never holds an ID number, a phone, an account number or a
  balance. First such page: "החשבונות שלי באתרי הקופות" (in which sites the
  owner has a pension fund and a study fund, and in which years). Its hub
  card is `yellow_bg` with the line "סטטוס: מחכה למילוי" until it is filled.
  Under the first table that page has two more tables (2026-12-26, the user
  asked): one for the pension fund and one for the study fund. Each row is a
  year, newest first; each column is a site, in the order of the first table;
  a cell holds ✅ when the owner has that fund on that site in that year, and
  is empty otherwise. A short card above each table says what the mark means.
  When the years of the first table change, change the two tables too.
  Every table on a Notion page must fit the page width, with no horizontal
  scroll (2026-12-26, the user asked): never a pipe table. Write it as
  `<table fit-page-width="false" header-row="true">` with a `<colgroup>`
  that gives every column a fixed small width, and keep the sum of the
  widths under 600 (for example 70 for a year column and 85 for each site
  column). `fit-page-width="true"` alone did not work inside a tab: the last
  column still needed a scroll. Keep the column titles short (one or two
  words) so they fit the narrow columns.
- **An LLM call page describes the call only**: what the model reads, the
  input, the output, the schema, and the fields per type. It does not list
  the checks or what happens after the gate. It links to the gate with one
  card.
- **A code gate page describes the checks**: the general checks, the checks
  per document type (as cards that link to the type pages), and what
  happens with the result.
- When a new document type or paper is added, add it to the matching
  Accounting page, or create a new group page when the documents depend on
  each other and on no existing group.
- **A code gate's "Checks per type" tab** has one card per document type
  (plus one for a checklist row without a type). The card title links to
  a child page of the gate page, named "<Type> checks", that lists every
  check of that type in the order the code runs it, as one card per check
  ("What", "Runs", "Fails when"). The list is complete: it repeats the
  checks all types share (`legible`, `expected_type`, the ID checks),
  never only the type's own checks. The card's gray line names the same
  checks in order, and a "Fields" line links to the type's extraction
  page. When a type's `verify` list changes, update both the child page
  and the card.

### Animated cartoon explainers are the standard

When a topic is a mechanism with states and events (a thing moves between
places, and buttons or timers change what happens to it), do not stop at a
static flow chart. Build an **interactive cartoon animation** as a Claude
artifact, in the style of "Agent Message Flow"
(https://claude.ai/artifact/WbMaq15UPjgLKjvPT6zK6v). The user prefers this
to any other way of explaining a mechanism (2026-10-13). Whenever a concept
can be shown this way, build it, and link it from the Notion page of that
topic.

- **One scene**, an inline SVG: stations (the planner, the queue, the
  worker, the client, the side spots) drawn as simple cartoon characters
  and places. One **character** is the thing being explained (an envelope
  for a message, a file for a document) and it travels between the
  stations. Each station has an English label, a Hebrew line, and the
  function name in small monospace text.
- **Event buttons** under the scene, one per real event (timer fires, send
  now, pause, resume, regenerate, admin approves, client replies, retry).
  A button is enabled only in the states where the real page offers it.
  Pressing it animates the character and lights the station it ends at.
- **Manual step walking is required** (2026-10-14). Every run is a list of
  named resting steps (for example "On the desk → At the door → Measured →
  Stamp → Result"), and the user can walk them by hand: a "Next ▶" button,
  a "◀ Back" button, "↺ Start again", and one clickable chip per step so
  any step can be opened directly. Going forward one step plays that step's
  small motion; jumping back or far forward draws the step at once. "Play"
  is only a timer that presses Next; it must never be the only way to see a
  step. Mode toggles (vendor, review mode) redraw the current step in place.
  Buttons that cannot act in the current step are greyed, never hidden.
- **A state chip** with a coloured dot, and **toggles** for modes that
  change the outcome (review mode, provider down).
- **A log line** after every event: one plain English sentence, the same
  in Hebrew, and a code chip with the function chain that ran
  (`inboundTurn → removeFutureMessage → setFutureMessage`).
- **A state × event grid** under the scene: every state as a row, every
  event as a column, one emoji plus three words per cell, "—" when the
  button is hidden. A cell outlined in red marks a known bug.
- Motion is small and literal: a belt moves, a clock ring counts down, a
  stamp slams, a phone buzzes, a paused character shows "z z z". Respect
  `prefers-reduced-motion`.
- Fonts: Fredoka for titles, Rubik for text, JetBrains Mono for code.
  Colours as tokens: queue teal, admin purple, pause yellow, failure red,
  sent green. Light and dark theme.
- The Notion page gets the same link card as a flow chart (rule above):
  a `blue_bg` callout in the process tab, title = link "(open the chart)",
  gray lines "Shows:" and "Try:" (what to press). Before building a new
  animation, list the existing artifacts and reuse a matching one.
