## ADDED Requirements

### Requirement: The stage that reads the content of a file is named file_content_extraction
The LLM stage that reads one file and returns the content of that file as fields SHALL be named `file_content_extraction`. Every call of the stage SHALL be stored under that name, and every screen that names the stage of a call SHALL show the label "File Content Extraction". The name `extract_document` SHALL NOT be used for a new call.

Every call of the stage that was stored under the name `extract_document` SHALL be shown, counted and filtered under `file_content_extraction`, together with the new calls, as one stage.

The primary model and the backup model that the admin chose for the stage, for each agent type, SHALL stay as they were before the rename, and the models tab SHALL show them under the stage `file_content_extraction`.

The request that the stage sends to the model SHALL NOT change because of the rename. A trace step that was stored before the rename SHALL keep the stage name it was stored with.

#### Scenario: A new call of the stage
- **WHEN** a file is tied to a document and the stage reads the file
- **THEN** the stored call has the stage `file_content_extraction`, and the conversation trace shows it with the label "File Content Extraction"

#### Scenario: Calls stored before the rename
- **WHEN** a client has 4 calls of the stage that were stored under `extract_document`, and 1 call stored after the rename
- **THEN** the cost tab shows one line for the stage, "File Content Extraction", with 5 calls

#### Scenario: The chosen models are kept
- **WHEN** the admin had chosen a primary model and a backup model for the stage of the capital declaration agent type before the rename
- **THEN** the models tab of that agent type shows the same two models for the stage `file_content_extraction`, and the next call of the stage runs on that primary model

#### Scenario: An agent type with no chosen model for the stage
- **WHEN** no model was ever chosen for the stage of an agent type
- **THEN** after the rename the stage of that agent type still runs on the default model of the stage

#### Scenario: A trace step stored before the rename
- **WHEN** the admin opens a `translate_request` step that was stored for a call of the stage before the rename
- **THEN** the step shows the stage name `extract_document`, as it was stored

#### Scenario: The evals stage
- **WHEN** the owner runs the evals with `--stages file_content_extraction`
- **THEN** the cases of the stage run, and the report names the stage `file_content_extraction`
