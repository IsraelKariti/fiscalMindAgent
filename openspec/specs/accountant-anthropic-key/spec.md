# accountant-anthropic-key Specification

## Purpose

Lets an admin give one accountant dedicated Anthropic API keys (a main key and a backup key), so every Anthropic call made for that accountant is billed on that accountant's keys only and never on the deployment's generic key, while every other accountant keeps using the generic key.

## Requirements

### Requirement: An admin can save a main key and a backup key for an accountant
An admin SHALL be able to save, from an accountant's admin page, up to two dedicated Anthropic API keys for that accountant: one main key and one backup key. Both are optional: an accountant with no dedicated key uses the deployment's generic key. The backup key SHALL be accepted only when the accountant has a main key, and SHALL be refused when it is the same key as the main key. While an accountant has a main key and no backup key, the page SHALL show a note that no backup key is set. Only an admin SHALL be able to save, replace, remove or re-check a key; an accountant, a staff member and an unauthenticated request SHALL be refused. The server SHALL refuse a key for an account that is an admin, for an account that is a staff viewer of another accountant, and for an unknown account. The server SHALL trim surrounding white space and SHALL refuse, without calling Anthropic, a value that does not look like an Anthropic API key or that is an Anthropic admin key. Saving a key in a slot that already holds one SHALL replace it. The key card SHALL be shown, and a key SHALL be accepted, only when the deployment can call Anthropic (its generic key is set).

#### Scenario: Main key saved
- **WHEN** an admin pastes a valid key ending in `Ab3d` as the main key of an accountant with no dedicated key and saves
- **THEN** the key is stored for that accountant, the card shows a main key ending in `Ab3d` with the date, and a note says that no backup key is set

#### Scenario: Backup key added later
- **WHEN** the admin then saves a valid key ending in `Zx9q` as the backup key
- **THEN** the card shows both keys and the note is gone

#### Scenario: Backup without a main key
- **WHEN** an admin tries to save a backup key for an accountant with no main key
- **THEN** the save is refused with an error saying a main key is needed first

#### Scenario: Same key twice
- **WHEN** an admin saves as the backup key the same key that is the main key
- **THEN** the save is refused with an error saying the two keys must be different

#### Scenario: Not an Anthropic key
- **WHEN** an admin saves the text `hello` as a key
- **THEN** the save is refused with an error saying the value is not an Anthropic API key, no call is sent to Anthropic, and nothing is stored

#### Scenario: Admin key refused
- **WHEN** an admin saves a value that starts with `sk-ant-admin`
- **THEN** the save is refused with an error saying an admin key cannot make model calls

#### Scenario: Non-admin refused
- **WHEN** an accountant's own session sends the save request for their own account
- **THEN** the request is refused and nothing is stored

#### Scenario: Deployment without Anthropic
- **WHEN** the deployment has no generic Anthropic key
- **THEN** the accountant page shows no key card and a save request is refused

### Requirement: A key is checked with Anthropic before it is saved
Before storing a new or replacement key, the server SHALL make one minimal model call to Anthropic with that key. When Anthropic answers the call, the key SHALL be stored. When Anthropic refuses the call or cannot be reached, the key SHALL NOT be stored, the key that was in that slot before (if any) SHALL stay, and the admin SHALL see the reason in plain words together with Anthropic's error text. An answered check call SHALL be recorded as an LLM call of that accountant on that key. A check call SHALL NOT open a provider hold.

#### Scenario: Cancelled key
- **WHEN** an admin saves a key that was deleted in Anthropic's console
- **THEN** the save is refused, the card shows "Anthropic refused this key" with Anthropic's error text, and nothing is stored

#### Scenario: Replacement refused keeps the old key
- **WHEN** an accountant has a working main key ending in `Ab3d` and the admin tries to replace it with a key that Anthropic refuses
- **THEN** the key ending in `Ab3d` stays stored and in use

#### Scenario: Anthropic unreachable
- **WHEN** the check call gets no answer from Anthropic
- **THEN** the save is refused with an error saying the key could not be checked, and nothing is stored

### Requirement: A key is a secret that is never shown again
Each dedicated key SHALL be stored encrypted in the database, with the deployment's existing secret-encryption key. After a save, no reply of the server SHALL contain the key: the admin page SHALL show only that a key is set, its last 4 characters, and when it was set. A key SHALL NOT appear in a server log line, an audit row, an alert, a recorded LLM call, or an error message. The key field of the card SHALL hide the typed value and SHALL be emptied after a save, successful or not. Each environment SHALL hold only the keys saved in it. A stored key that the server cannot read back SHALL be treated as a set-aside key with the reason "cannot be read".

#### Scenario: Page reload after a save
- **WHEN** an admin reloads the accountant page after saving a main key ending in `Ab3d`
- **THEN** the page shows "main key set, ends in Ab3d" and the date, and no reply of the server carries the key

#### Scenario: Database value
- **WHEN** the stored row is read directly from the database
- **THEN** the key column holds an encrypted value, and only the last 4 characters are readable

#### Scenario: Audit of a save
- **WHEN** an admin saves a key
- **THEN** one audit row names the admin, the accountant, the slot (main or backup) and the last 4 characters, and holds no other part of the key

### Requirement: An accountant with a dedicated key never uses the generic key
While an accountant has at least one dedicated key stored, usable or not, no call the application makes for that accountant to an Anthropic model SHALL be sent with the generic key. Every such call (every LLM stage, the primary model and the backup model alike, and every turn of a tool loop) SHALL be sent with the main key when it is usable, else with the backup key when it is usable, else SHALL NOT be sent. A call for an accountant with no dedicated key, and a call that belongs to no accountant, SHALL be sent with the generic key. Calls to other providers SHALL NOT change. The evals harness and the probe of a provider hold SHALL always use the generic key. A saved, replaced or removed key SHALL take effect from the next request the application starts, in every running process, without a restart. The dedicated keys SHALL NOT change which models are offered, the per-stage model settings, the daily spend cap, or the cost the app records.

#### Scenario: Accountant with keys
- **WHEN** the planner runs on an Anthropic model for a client of an accountant with a usable main key
- **THEN** the request is sent to Anthropic with that accountant's main key

#### Scenario: Accountant without a key
- **WHEN** the same stage runs for a client of an accountant with no dedicated key
- **THEN** the request is sent with the generic key

#### Scenario: Other provider
- **WHEN** a stage of an accountant with a dedicated key runs on a Gemini model
- **THEN** the call is sent exactly as before

#### Scenario: Anthropic as the backup model
- **WHEN** a stage's Gemini primary fails and its Anthropic backup model takes the call for a client of an accountant with a dedicated key
- **THEN** the backup model's call is sent with the accountant's dedicated key

#### Scenario: No usable key
- **WHEN** a stage runs on an Anthropic model for an accountant whose main and backup keys are both set aside
- **THEN** no request is sent to Anthropic with any key, the generic key included

#### Scenario: Evals harness
- **WHEN** the evals harness runs a stage on an Anthropic model
- **THEN** the call uses the generic key, whatever keys are saved

### Requirement: A rejected key is set aside and the accountant's other key takes the calls
When Anthropic rejects a call sent with a dedicated key for a reason that belongs to the key or its workspace (the key is invalid or cancelled, a permission is missing, the credit is exhausted, or a spend or usage limit is reached), the system SHALL set that key aside and SHALL send the same request again, inside the same call, with the accountant's other key when that key is usable. A rate-limit answer SHALL be retried on the same key as today, and SHALL set the key aside only when it outlives the retries. While a key is set aside, no request SHALL be sent with it except the check call. A server error, a timeout or a network failure on a dedicated key SHALL be handled as today, on the same key, and SHALL count as a failure of Anthropic like a failure on the generic key. Setting a key aside SHALL NOT affect any other accountant.

#### Scenario: Main key cancelled during real work
- **WHEN** a classification call for an accountant with two keys gets "invalid x-api-key" on the main key
- **THEN** the main key is set aside, the same request is sent with the backup key, and the file is classified from that answer

#### Scenario: Calls after the main key is set aside
- **WHEN** the next planner call runs for the same accountant
- **THEN** it is sent with the backup key and no request is sent with the main key

#### Scenario: Spend limit of the workspace reached
- **WHEN** Anthropic answers a call on the main key with an error saying the usage limit is reached, and the backup key is in the same workspace and gets the same answer
- **THEN** both keys are set aside and no request goes out on the generic key

#### Scenario: Rate limit that passes
- **WHEN** a call on the main key gets one rate-limit answer and the retry succeeds
- **THEN** the answer is used and the main key stays in use

#### Scenario: Another accountant
- **WHEN** accountant A's keys are set aside
- **THEN** accountant B's calls, on B's own keys or on the generic key, are not changed

### Requirement: With no usable key, only that accountant's Anthropic work waits
While an accountant has dedicated keys and none of them is usable, the system SHALL treat Anthropic as held for that accountant's calls, and for no other accountant, by the rules of a provider hold (openspec `llm-provider-outage`): a stage whose backup model is on another provider runs on that backup; any other call is refused before it is sent as "provider held"; the content of messages and files that wait is not judged and not shown to a model; the client is marked as held by the system, not as draft-failed and not paused; the accountant sees the neutral waiting state and never the cause; an admin sees one trace step per held turn; and a client who wrote during the wait gets at most one calm acknowledgement under the existing delay rule. No provider hold SHALL open because of it, and the outage of one accountant's keys SHALL NOT refuse or delay a call of another accountant.

#### Scenario: Both keys rejected in one call
- **WHEN** the injection screen runs on an Anthropic model with no backup model, the main key is rejected and then the backup key is rejected
- **THEN** the message is marked as waiting for the safety check, the client is marked held, no block is recorded, and no request is sent with the generic key

#### Scenario: Main key rejected and no backup key
- **WHEN** an accountant has only a main key and Anthropic rejects it
- **THEN** that accountant's Anthropic work waits, exactly as when both keys are rejected

#### Scenario: Stage with a backup model on another provider
- **WHEN** the extraction stage has an Anthropic primary and a Gemini backup model and the accountant has no usable key
- **THEN** the call is sent to the Gemini backup model and recorded as a fallback, as during a provider hold

#### Scenario: Accountant's view
- **WHEN** the accountant opens a client whose work waits because of their keys
- **THEN** they see the waiting state text, no error wording, and no mention of a key or a provider

#### Scenario: Another accountant during the wait
- **WHEN** accountant A has no usable key and a planner call runs for a client of accountant B
- **THEN** B's call is sent as usual

### Requirement: The admin is told about a set-aside key and about waiting work
When a key is set aside, the system SHALL raise one alert (an alert row and the admin email) naming the accountant, the slot, the reason in plain words and Anthropic's error text, and SHALL write one audit row. The alert SHALL be a warning while the accountant still has a usable key and critical when no usable key is left. A sustained problem SHALL produce, per hour, at most one alert per key and one "no usable key" alert per accountant. The accountant's admin page SHALL show each set-aside key with the reason, the error text and the time. While an accountant has no usable key, every admin page SHALL show, in the bar that shows provider holds, one line naming the accountant, the reason, since when, and the number of that accountant's clients waiting.

#### Scenario: Main key set aside, backup working
- **WHEN** the main key is set aside because the credit is exhausted and the backup key works
- **THEN** one warning alert names the accountant, "main key" and "payment or credit problem", and the admin bar shows no line for this accountant

#### Scenario: No usable key
- **WHEN** the backup key is then set aside too and three clients of the accountant wait
- **THEN** one critical alert is raised, and every admin page shows a bar line with the accountant's name, the reason, the time and "3 clients waiting"

#### Scenario: Sustained problem
- **WHEN** forty calls of the accountant are refused during the same hour
- **THEN** no further alert is raised

### Requirement: A set-aside key is checked again and the work recovers by itself
While a key is set aside, the system SHALL repeat the check call with that key at the interval of the provider probe (`LLM_OUTAGE_PROBE_SECONDS`). An admin SHALL be able to run the check at once from the accountant page ("check again") and SHALL see its result. When Anthropic answers the check, the key SHALL be used again. When the check fails, the key SHALL stay set aside, the page SHALL show the new error text and time, and no new alert SHALL be raised. A key that cannot be read SHALL NOT be checked again; it stays set aside until it is replaced. When an accountant who had no usable key has one again (a check succeeded, or the admin saved a key that passed its check), the system SHALL recover that accountant's waiting clients in the order of the provider-hold recovery (waiting messages screened, held files analyzed, then one planner run per client), SHALL raise one informational alert naming the accountant and the number of clients recovered, and SHALL remove the bar line. Nothing a client sent during the wait SHALL be lost or need resending.

#### Scenario: Credit added
- **WHEN** the admin adds credit in Anthropic's console and the next check of the main key gets an answer
- **THEN** the main key is used again, and the waiting clients of that accountant are recovered without any admin action in the app

#### Scenario: Check again still failing
- **WHEN** the admin presses "check again" and Anthropic still refuses the key
- **THEN** the card keeps the set-aside state and shows the new error text, and no second alert email is sent

#### Scenario: New key saved while work waits
- **WHEN** an accountant has no usable key, two clients wait, and the admin saves a new main key that passes its check
- **THEN** both clients are recovered and each gets one reply for everything they sent during the wait

#### Scenario: Main key returns while the backup key was serving
- **WHEN** the main key was set aside, the backup key served the calls, and a later check of the main key succeeds
- **THEN** the accountant's next Anthropic call uses the main key again and no recovery run is needed

### Requirement: An admin can remove a key
An admin SHALL be able to remove a dedicated key from the accountant page, after confirming in an in-app dialog. Removing a key SHALL delete the stored secret. The main key SHALL NOT be removable while a backup key is stored; the admin removes the backup key first or replaces the main key. When the key being removed is the accountant's last dedicated key, the dialog SHALL say that the accountant's Anthropic calls will go back to the generic key, and after the removal the accountant SHALL use the generic key and any work of theirs that was waiting for a key SHALL be recovered. Deleting the accountant SHALL delete their keys. Each removal SHALL write one audit row.

#### Scenario: Remove the backup key
- **WHEN** an admin removes the backup key and confirms
- **THEN** the stored backup key is deleted, the main key stays in use, and the card shows the note that no backup key is set

#### Scenario: Remove the main key with a backup stored
- **WHEN** an admin tries to remove the main key while a backup key is stored
- **THEN** the removal is refused with an error saying to remove the backup key first or replace the main key

#### Scenario: Remove the last key
- **WHEN** an admin removes the only key of an accountant and confirms the dialog that names the generic key
- **THEN** the key is deleted, the card shows that the accountant uses the generic key, and the accountant's next Anthropic call goes out on the generic key

#### Scenario: Cancel
- **WHEN** the admin opens the confirmation and cancels
- **THEN** the key stays stored and in use

### Requirement: The records show which key served a call
Every recorded LLM call that was sent on a dedicated key SHALL carry that key's last 4 characters; a call sent on the generic key or to another provider SHALL carry none. The admin call browser's call modal SHALL show, on a call served by a dedicated key, one line "dedicated key, ends in <4 characters>". When a call for a client moved from one dedicated key to the other, the client's trace SHALL carry one code step saying so, with the reason and Anthropic's error text, visible to admins only like every code step. The accountant's admin page SHALL show the number of calls and the total cost the app recorded on the accountant's dedicated keys since the accountant got a main key, and the same two numbers for each current key, so the admin can compare them with Anthropic's console. As a check of the "never the generic key" rule, the page SHALL also show the number of Anthropic calls of the accountant that started after the accountant got a main key and were sent on the generic key; this number is expected to be 0.

#### Scenario: Call served by the main key
- **WHEN** an admin opens, in the call browser, a planner call that was answered on a key ending in `Ab3d`
- **THEN** the modal shows "dedicated key, ends in Ab3d"

#### Scenario: Call served by the generic key
- **WHEN** an admin opens a call of an accountant with no dedicated key
- **THEN** the modal shows no key line

#### Scenario: Trace step of a key change
- **WHEN** an admin opens, with code steps on, the trace of a client whose call moved from the main key to the backup key
- **THEN** the timeline shows one step naming the stage, the two key endings, the reason and the error text, before the call row

#### Scenario: Recorded cost on the keys
- **WHEN** an accountant's main key ending in `Ab3d` served 12 calls that recorded 3.40 USD and the backup key ending in `Zx9q` served 2 calls that recorded 0.60 USD
- **THEN** the key card shows "14 calls, $4.00 on the dedicated keys", "12 calls, $3.40" beside the main key and "2 calls, $0.60" beside the backup key

#### Scenario: Check number
- **WHEN** an accountant got a main key last week and every Anthropic call of theirs since then went out on a dedicated key
- **THEN** the key card shows "0 calls on the generic key since the main key was set"

#### Scenario: Call that was already running when the key was saved
- **WHEN** a planner call started on the generic key one second before the admin saved the accountant's first main key, and was answered after the save
- **THEN** that call carries no key mark and is not counted in the check number, because it started before the accountant got a main key
