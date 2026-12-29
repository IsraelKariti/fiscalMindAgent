# analysis-data Specification

## Purpose

Gives a person the numbers of the platform for analysis by a script, as plain rows with no personal data: the usage and cost of the models, the clients and their messages, the documents and files, and the website downloads. Defines which data pages exist, what a row may hold, how the pages are read, the list that describes them, and the skill that teaches an AI assistant to read them.

## Requirements

### Requirement: The data pages for analysis
The admin API SHALL have a fixed list of data pages for analysis. Each data page SHALL return rows of one kind, and SHALL be opened by one permission. A data page SHALL only read: no request of a data page SHALL change anything.

| Data page | One row is | Permission |
| --- | --- | --- |
| `llm-calls` | One call to a model | `data.usage` |
| `agents` | One agent of an accountant | `data.clients` |
| `clients` | One client | `data.clients` |
| `messages` | One message between an agent and a client, sent, received, waiting or discarded | `data.clients` |
| `documents` | One document asked from a client | `data.documents` |
| `document-events` | One thing that happened to one document: collected, approved, failed its check, stated by the client, replaced, changed | `data.documents` |
| `files` | One file of a client: sent by the client, downloaded from a website, or cut out of a larger file | `data.documents` |
| `website-downloads` | One download from an external website for a client | `data.downloads` |

A full admin SHALL be able to read every data page. A limited admin SHALL be able to read a data page only when he holds its permission. Anyone else SHALL be refused.

#### Scenario: One subject only
- **WHEN** a person who holds `data.usage` and no other data row requests the `llm-calls` page and then the `clients` page
- **THEN** the first request returns rows, and the second is refused with the response that says he has no permission, and returns no row

#### Scenario: A person with no admin access
- **WHEN** an accountant who is not an admin requests any data page
- **THEN** the server refuses it

#### Scenario: A data page changes nothing
- **WHEN** a person reads every data page he may read
- **THEN** no client, message, document, file, download or call is changed, and no message is sent

### Requirement: A row holds no personal data
A row of a data page SHALL hold only ids, types, statuses, code keys, yes/no values, dates, durations, counts, token counts and costs.

A row SHALL NOT hold: the name of a client, an accountant, a team member or an agent; a phone number; an email address; an ID number; the text or the subject of a message; a prompt or any part of a request to a model; an answer of a model; an error text; the name or the content of a file; the name of a document (it can hold a company or an employer); an answer to a questionnaire; a setting of an account; a key, a token, a password or any other secret.

A text value SHALL be returned only when it comes from a fixed list of codes of the platform. A stored free text that is useful for analysis SHALL be returned as a code of a fixed list, with `other` for a text the list does not know. A stored value that holds several fields together SHALL never be returned as it is: only named single values of it.

A data page SHALL name an accountant, an agent and a client by id only.

#### Scenario: A client with known personal values
- **WHEN** a client exists whose name, phone, email, ID number, message text, file name, document name and LLM call request and answer each hold a known marker text, and every data page is read
- **THEN** no reply of any data page holds any of the marker texts

#### Scenario: An LLM call
- **WHEN** the `llm-calls` page returns the row of a call
- **THEN** the row holds the stage, the model, the token counts, the cost and the duration of the call, and not its request, its answer or its error text

#### Scenario: A failed download
- **WHEN** a website download failed with a stored error text
- **THEN** its row holds a failure code of the fixed list, or `other`, and not the text

### Requirement: The pages answer the owner's questions
The data pages together SHALL hold what is needed to compute, with no other source:

- the usage and the cost of the models per accountant, per agent, per client, per day, per call, per stage, per model and per run of the planner;
- how many clients each agent has, the state of each client, and the dates a client was added, started, declined, was stopped and was completed;
- how many messages were sent and received per client, and when;
- how many documents were asked from each client, the type and the state of each, when each was collected and when it was approved;
- how many files each client sent, how many were downloaded from a website, and the type the platform found for each;
- how many website downloads were tried per site, how many delivered a document, and why the others failed.

The `llm-calls` page SHALL carry the id of the client, the id of the message and the id of the planner run of a call when it has them, so that calls can be grouped per client and per conversation turn. Every page about a client SHALL carry the id of the client, of his agent and of his accountant.

Test clients and deleted clients SHALL be in the pages, each marked as such, so that the reader can leave them out.

#### Scenario: Cost per client per day
- **WHEN** a script reads the `llm-calls` page of one accountant for one month
- **THEN** every row has the client id, the date and the cost, so the script can add up the cost of each client on each day

#### Scenario: Documents collected per client
- **WHEN** a script reads the `documents` page and the `document-events` page of one agent
- **THEN** it can count for each client how many documents were asked and how many were collected, and the time between the first message to the client and each collection

#### Scenario: Time to completion
- **WHEN** a script reads the `clients` page
- **THEN** a completed client has the date he was added and the date he was completed, when the platform recorded it

#### Scenario: Test clients are marked
- **WHEN** the `clients` page returns a test client and a deleted client
- **THEN** the first row says it is a test client and the second holds the date of the deletion

### Requirement: A data page is filtered and read in pages
Every data page SHALL accept these filters, each optional: one accountant, one agent, one client, a first date and time, and a last date and time. The dates SHALL apply to the main date of the row (for a call, a message, a file or a download: when it was created; for a document event: when it happened). A filter that a data page cannot apply SHALL be refused, not ignored.

A data page SHALL return its rows oldest first, at most 1,000 in one reply unless the request asks for another number, and never more than 5,000. When more rows are left, the reply SHALL hold a value that the next request sends back to get the rows that follow. Reading until no such value is returned SHALL give every row of the filter exactly once; a row added while the reading goes on MAY appear at the end.

Every reply SHALL name its columns, in a fixed order, also when it holds no row.

A request with a filter value the server cannot read SHALL be refused with a response that names the filter, and SHALL return no row.

#### Scenario: Reading everything
- **WHEN** a script requests the `llm-calls` page with no filter and then keeps sending back the value of each reply until none is returned
- **THEN** it has every call exactly once, oldest first

#### Scenario: One accountant, one month
- **WHEN** a script requests the `messages` page with an accountant id, a first date and a last date
- **THEN** every returned row is a message of a client of that accountant, created between the two dates

#### Scenario: A page size above the limit
- **WHEN** a request asks for 50,000 rows in one reply
- **THEN** the server refuses it and names the limit

#### Scenario: A bad date
- **WHEN** a request sends a first date that is not a date
- **THEN** the server refuses it with a response that names the filter

### Requirement: A read of a data page cannot slow the platform down
One request of a data page SHALL be limited in time. A request that runs longer than the limit SHALL be stopped, and its response SHALL say that the request took too long and that narrower dates are needed. The limit SHALL NOT stop or delay the agents, the conversations or the other screens.

#### Scenario: A request that is too heavy
- **WHEN** a request of a data page runs longer than the time limit
- **THEN** it is stopped, the response says to narrow the dates, and a conversation that runs at the same time continues

### Requirement: The list of data pages describes itself
One request SHALL return the list of the data pages the person may read. For each data page the list SHALL hold its name, one sentence that says what a row is, its address, the filters it accepts, and every column with its name, its kind and one line that says what it means. A data page the person may not read SHALL NOT be in the list. The request SHALL be open to every full admin and every limited admin; a limited admin who holds no analysis data permission SHALL get an empty list.

The list SHALL come from the same definitions the data pages are served from, so the list and the replies cannot differ.

The data pages SHALL have no screen of their own in the admin panel: the list is how a person, a script or a tool learns what can be read.

#### Scenario: A script learns what it can read
- **WHEN** a person who holds `data.usage` and `data.downloads` requests the list
- **THEN** the list holds the `llm-calls` page and the `website-downloads` page with their columns, and no other data page

#### Scenario: The columns of the list are the columns of the reply
- **WHEN** a script reads the list and then one data page of it
- **THEN** the columns the reply names are the columns the list gave for that page, in the same order

#### Scenario: A limited admin with no data row
- **WHEN** a person who holds only `screen.usage` requests the list
- **THEN** the list is empty

### Requirement: A skill teaches an AI assistant to read the data pages
The project SHALL hold one skill in the open Agent Skills format: a folder with one instructions file that has a name and a description. The owner SHALL be able to pack it into one file and give it to a person, who adds it to his own AI assistant.

The skill SHALL tell the assistant: that the person must be signed in to the site in his browser; to read the list of data pages first and to use only the pages and the columns the list returns; how to send the filters; how to read the following pages until none is left; to count and add up inside the browser page and to bring back only the result; and what to tell the person when a request is refused or takes too long.

The skill SHALL hold no key, no password, no token, no row of data, no personal data and no list of columns. A change of the columns of a data page SHALL need no change of the skill.

The skill SHALL give the person nothing by itself: without the permission of a data page, an assistant that follows the skill SHALL still be refused that page.

#### Scenario: A person with one data row uses the skill
- **WHEN** a person who holds `data.usage` only adds the skill to his assistant, is signed in to the site, and asks for the cost per client per day of last month
- **THEN** the assistant reads the list, reads the `llm-calls` page of that month to its end, and answers with the cost of each client on each day

#### Scenario: A question about a page he may not read
- **WHEN** the same person asks how many documents each client sent
- **THEN** the assistant finds that the list holds no documents page, and tells him that this data is not open to him and that the owner can open it

#### Scenario: A column is added to a data page
- **WHEN** a later change adds an approved column to a data page
- **THEN** an assistant with the unchanged skill sees the new column in the list and can use it

#### Scenario: The skill holds no secret
- **WHEN** the skill folder is read in full
- **THEN** it holds no key, no password, no token and no personal data

### Requirement: A column is added only on purpose
The columns of every data page SHALL be a fixed, approved list. The automated checks of the project SHALL fail when a data page returns a column that is not in the approved list, when it stops returning one that is, and when a known personal value of a test client appears in a reply.

#### Scenario: A column added without approval
- **WHEN** a change makes a data page return one more column and does not add it to the approved list
- **THEN** the automated checks fail

#### Scenario: A new field of a stored table
- **WHEN** a later change adds a field to a table a data page reads
- **THEN** the data page does not return the new field until it is added to the page on purpose
