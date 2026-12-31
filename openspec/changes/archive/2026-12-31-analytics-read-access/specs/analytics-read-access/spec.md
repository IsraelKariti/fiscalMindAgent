## Purpose

Lets a person outside the project build dashboards on the platform's numbers (cost, usage, productivity of the agents) through a database user that can read a fixed set of views and nothing else. The views hold no personal data of a client or an accountant and no secret.

## ADDED Requirements

### Requirement: The analytics views show numbers and codes only
The database SHALL hold a schema named `analytics` with views for an outside analyst. Every column of every view SHALL be one of these kinds: an id, a reference to another row, a status, a type or code key that the code defines, a true/false flag, a timestamp, a duration, a count, a size, a token count, a price or a cost.

A view SHALL NOT show, in any column and in any form: the name of a client, an accountant, a staff member or an agent; a phone number; an email address; an ID number; the text or the subject of a message; the request or the answer of an LLM call; the error text of a provider or of a website; a file name, a file label, a storage path or a file fingerprint; the content or the extracted fields of a file; an answer of a client to a question; a note; a login token, a password, a user code or an API key, or a part of one.

A view SHALL NOT show a JSON column of a table as it is. A value that sits inside a JSON column SHALL be shown only when it is named one by one in the view and is of an allowed kind.

A free text column of a table SHALL be shown only as a code that the view derives from it by a fixed rule (for example the failure reason of a website download), and never as the text itself.

#### Scenario: A client with personal data
- **WHEN** a client exists with a name, a phone number, an email address, an ID number, a spouse, a note, a message with a body, an LLM call with a request and an answer, and a file with a name
- **THEN** none of these values appears in any row of any view of the `analytics` schema

#### Scenario: The details of a code step
- **WHEN** a code step is stored with details that hold the client's name and a file name
- **THEN** the view of the code steps shows the step name, its time, its client id and the id of the check that refused it, and shows nothing else of the details

#### Scenario: A failed website download
- **WHEN** a website download failed and its stored error is the raw text the site returned
- **THEN** the view shows a failure code from a fixed list (for example "no documents", "login details refused", "other") and does not show the text

### Requirement: The views cover cost, usage and productivity
The `analytics` schema SHALL let the analyst answer these questions without any other access:

- Cost and usage: for every LLM call, its stage, provider, model, result (ok or error), number of attempts, duration, token counts, cost, app version, whether a backup model answered it and why, and the client, the agent and the accountant it belongs to (as ids).
- Agents and clients: for every agent, its type, whether it is enabled, its tax year and when it was made; for every client, its agent, whether it is a test client, whether it is paused, whether its collection is complete, and the times it was made, deleted, declined, stopped for lateness, handed off and completed by the agent.
- Messages: for every message, its client, its direction, its channel, its status, the reason it was written, the times it was made, scheduled and sent, and whether and why it was discarded.
- Documents: for every item of a client's document list, its document type, its status, how it was closed (a file, the questionnaire, the chat, a website download, the accountant) and the times it was made and last changed; and for every document, the time of each event of its life (collected, approved, check failed, stated, retired).
- Files: for every file, its client, its item, whether the client sent it or a website download brought it, whether it was cut from a larger file, its size, its number of pages when known, the result of its check, and the times it arrived and was checked.
- Website downloads: for every download, its client, its site, its status, its tax year, the number of one-time-code attempts, the failure code, and the times the client agreed, the code was asked and the files were delivered.
- Code steps: for every stored step, its name, its time, who did it (agent, admin, accountant, system), its severity, its client and agent, its planner run, its LLM call, and the id of the check that refused it.

Rows of a test client and of a deleted client SHALL be in the views, and the views SHALL let the analyst tell them apart from the rest.

Every row that belongs to a client SHALL carry the client's id, and every row that belongs to an agent SHALL carry the agent's id, so that rows of different views can be joined.

#### Scenario: Cost per stage and model
- **WHEN** the analyst sums the cost of the LLM calls of one week by stage and model
- **THEN** the sum equals what the admin cost screen shows for the same week, stages and models

#### Scenario: Documents collected by an agent
- **WHEN** the analyst counts, for one agent, the items whose status is collected, approved or stated, without the items of test clients
- **THEN** the count equals the number of collected items the workspace shows for the same clients

#### Scenario: Time until a document is approved
- **WHEN** a document was made on one day and approved three days later
- **THEN** the analyst can read both times and compute three days

#### Scenario: Success of website downloads per site
- **WHEN** one site had four downloads: two delivered, one with the failure code "no documents" and one with the failure code "login details refused"
- **THEN** the analyst can count the four rows by site, status and failure code

#### Scenario: A test client
- **WHEN** a client is marked as a test client
- **THEN** its rows are in the views and the view of the clients marks it as a test client

### Requirement: The reader role reads the analytics schema only
The database SHALL hold a role named `analytics_reader` that cannot log in by itself. The role SHALL be able to read every view of the `analytics` schema, including a view added later. The role SHALL NOT be able to read any table, view or sequence outside the `analytics` schema that holds data of the app. The role SHALL NOT be able to add, change or delete a row, through a view or in any other way, and SHALL NOT be able to make an object in the `analytics` schema or in the app's schema.

A view SHALL return its rows to the role although the role cannot read the tables behind the view.

#### Scenario: Reading a view
- **WHEN** a user that is a member of `analytics_reader` reads the view of the LLM calls
- **THEN** the rows are returned

#### Scenario: Reading a table of the app
- **WHEN** the same user reads the table of the clients, of the messages, of the LLM calls or of the stored login tokens
- **THEN** the database refuses with a permission error and returns no row

#### Scenario: Writing through a view
- **WHEN** the same user tries to change or delete a row through a view of the `analytics` schema
- **THEN** the database refuses with a permission error and no row changes

#### Scenario: A view added later
- **WHEN** a later migration adds a view to the `analytics` schema
- **THEN** a member of `analytics_reader` can read it without a further step

### Requirement: The analyst's access is one limited database user
The analyst SHALL reach the data only through a database login user that is a member of `analytics_reader`. The owner SHALL make this user by hand. Its password SHALL NOT be written in the repository, in a migration, in a log or in an app setting. The analyst SHALL NOT need, and SHALL NOT be given, an Azure account, an Azure role, a login to the app or the admin user of the database.

The steps that make the login user SHALL set these limits on it: a time limit of 30 seconds per query, at most 5 connections at a time, and read-only transactions by default.

The migration SHALL NOT stop a deploy when the database user that runs it is not allowed to make a role: it SHALL then make the schema and the views, write a warning, and leave the role to the owner's steps. The owner's steps SHALL work in both cases.

The owner SHALL be able to take the access away at any time by removing the login user, and the views and the role SHALL stay.

#### Scenario: A slow query
- **WHEN** the analyst's user runs a query that takes longer than 30 seconds
- **THEN** the database stops the query and the app keeps working

#### Scenario: Too many connections
- **WHEN** the analyst's user already holds 5 connections and opens another
- **THEN** the database refuses the new connection

#### Scenario: The deploy user cannot make a role
- **WHEN** the migration runs under a database user that is not allowed to make a role
- **THEN** the schema and the views are made, a warning is written, the migration ends well, and the owner's steps make the role and its rights

#### Scenario: The access is taken away
- **WHEN** the owner removes the analyst's login user
- **THEN** the analyst can no longer connect, and the views and the role `analytics_reader` are still there

### Requirement: A column enters a view only by a deliberate change
The repository SHALL hold one approved list of the columns of every view of the `analytics` schema. A test SHALL fail when a view of the schema has a column that is not on the list, lacks a column that is on the list, or has a column of a JSON type. The same test SHALL fail when a known personal value of a client it made (name, phone number, email address, ID number, message text, request of an LLM call, file name) appears in a row of any view.

A page of the project's documentation SHALL name every view and every column and say in plain words what it holds.

#### Scenario: A column is added to a view without the list
- **WHEN** a migration adds a column to a view and the approved list is not edited
- **THEN** the test fails and names the view and the column

#### Scenario: A personal value reaches a view
- **WHEN** a view is changed so that it shows the name of a client
- **THEN** the test fails and names the view
