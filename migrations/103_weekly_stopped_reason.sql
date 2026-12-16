-- 103: the reminder tools of the annual report agent (openspec
-- `weekly-reminder`). The yes/no mark of 102 becomes the agent's own reason.
--
--  * team_questions.weekly_stopped_reason: why `stop_weekly_reminders` stopped
--    the weekly reminders while this question is open, in Hebrew, as the
--    workspace shows it. NULL = the reminders go on. Cleared at the start of
--    every planner run; it ends with the question.
--  * clients.next_reminder_at / next_reminder_reason (102) stay: they hold the
--    reminder `create_future_reminder` created.

ALTER TABLE team_questions DROP COLUMN holds_reminders;
ALTER TABLE team_questions ADD COLUMN weekly_stopped_reason TEXT;
