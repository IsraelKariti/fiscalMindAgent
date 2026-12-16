-- 102: the fixed weekly reminder of the annual report agent (openspec
-- `weekly-reminder`). Code, not the planner, reminds a silent client.
--
--  * clients.next_reminder_at / next_reminder_reason: the time the agent set
--    for the next reminder, with its reason ("the client asked to be reminded
--    in two weeks"). NULL = the default, a week after the last message.
--  * clients.draft_failed_reason: why the last attempt failed, in Hebrew, when
--    code knows it (a missing template, an empty value). NULL = the planner
--    failed, or nothing failed.
--  * team_questions.holds_reminders: the agent said this open question is the
--    only thing left; no reminder goes out while the question is open.
--  * messages.plan_trigger: 'weekly_reminder' = written by code, in no
--    planning cycle.

ALTER TABLE clients
  ADD COLUMN next_reminder_at TIMESTAMPTZ,
  ADD COLUMN next_reminder_reason TEXT,
  ADD COLUMN draft_failed_reason TEXT;

ALTER TABLE team_questions ADD COLUMN holds_reminders BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE messages DROP CONSTRAINT messages_plan_trigger_check;
ALTER TABLE messages ADD CONSTRAINT messages_plan_trigger_check CHECK (plan_trigger IN (
  'client_message', 'agent_message_sent', 'file_verification', 'document_fetch',
  'kickoff', 'team_answer', 'admin_redraft', 'review_regenerate',
  'admin_unpause', 'resume', 'goal_reopened', 'channel_changed', 'weekly_reminder'
));
