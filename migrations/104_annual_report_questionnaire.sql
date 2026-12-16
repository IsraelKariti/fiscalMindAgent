-- 104: the fixed questionnaire of the annual report agent (openspec
-- `questionnaire-conversation`). Code asks the office's questions with buttons,
-- a list or a form; a tap is stored by code, free text by the planner.
--
--  * client_answers.option_ids: the chosen options of the question (ids of
--    src/agents/annualReport/questions.ts). Empty for a free-text question and
--    for every answer stored before this migration.
--  * client_answers.free_text: the client's free-text answer, or what the client
--    added beyond the options. `answer` stays the whole answer in readable
--    Hebrew (the option texts, then the free text).
--  * client_answers.source: 'tap' = the client chose an offered answer,
--    'text' = the planner read it in the client's words. NULL = older row.
--  * clients.questionnaire_approved_at: when the client approved the summary.
--    NULL = the questionnaire is open. The next question is never stored: it
--    is computed from the answers.
--  * messages.question_key: the question an outbound message asks, or an
--    inbound message answered by a tap. messages.offered_options: the answers
--    the client was offered ([{id, label}]), for the conversation screen.
--  * messages.plan_trigger 'questionnaire' = written by code, in no planning
--    cycle.
--  * wa_question_forms: the WhatsApp form (Meta flow id) of a question with
--    several answers, per WhatsApp Business Account. definition_hash is the
--    form's definition in code when the id was entered: a different hash now
--    means the form is out of date and the numbered text is sent instead.
--  * wa_question_contents: the three reusable Twilio contents
--    (scripts/createQuestionContents.ts). One Twilio account serves every
--    environment, so the ids are the same everywhere.

ALTER TABLE client_answers
  ADD COLUMN option_ids TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN free_text TEXT NOT NULL DEFAULT '',
  ADD COLUMN source TEXT CHECK (source IN ('tap', 'text'));

ALTER TABLE clients ADD COLUMN questionnaire_approved_at TIMESTAMPTZ;

ALTER TABLE messages
  ADD COLUMN question_key TEXT,
  ADD COLUMN offered_options JSONB;

ALTER TABLE messages DROP CONSTRAINT messages_plan_trigger_check;
ALTER TABLE messages ADD CONSTRAINT messages_plan_trigger_check CHECK (plan_trigger IN (
  'client_message', 'agent_message_sent', 'file_verification', 'document_fetch',
  'kickoff', 'team_answer', 'admin_redraft', 'review_regenerate',
  'admin_unpause', 'resume', 'goal_reopened', 'channel_changed', 'weekly_reminder',
  'questionnaire'
));

CREATE TABLE wa_question_forms (
  -- Meta WhatsApp Business Account id: an accountant's own, or the platform's (TWILIO_WABA_ID).
  waba_id         TEXT NOT NULL CHECK (waba_id ~ '^[0-9]{5,20}$'),
  -- The form's key in code (IntakeQuestion.formKey).
  form_key        TEXT NOT NULL,
  -- The published form's id in WhatsApp Manager.
  flow_id         TEXT NOT NULL CHECK (flow_id ~ '^[0-9]{5,30}$'),
  definition_hash TEXT NOT NULL,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (waba_id, form_key)
);

CREATE TABLE wa_question_contents (
  kind        TEXT PRIMARY KEY CHECK (kind IN ('two_buttons', 'list_of_four', 'form')),
  content_sid TEXT NOT NULL
);

INSERT INTO wa_question_contents (kind, content_sid) VALUES
  ('two_buttons', 'HX7478563145cdbec5a09bc79d0f80b4ac'),
  ('list_of_four', 'HXf39f188bd838a8ba9ad1baf359de7db5'),
  ('form', 'HX1577996121dc5dfea9c247ed893c5d58');
