-- The agent may end a planner run waiting (openspec `wait-for-team-answer`).
--
-- clients:
--   waiting_since   set when the last planner run ended on the `wait` tool
--                   (no message, nothing scheduled); cleared when the next
--                   planner attempt starts. The workspace reads it to tell a
--                   chosen wait from a lost run.
--   waiting_reason  the agent's own one-sentence reason, shown with the notice.
--
-- team_questions:
--   reminded_at     when the last reminder email went to the addressee of an
--                   open question; NULL until the first reminder.
--   reminder_count  how many reminders were sent.
ALTER TABLE clients ADD COLUMN waiting_since TIMESTAMPTZ;
ALTER TABLE clients ADD COLUMN waiting_reason TEXT;

ALTER TABLE team_questions ADD COLUMN reminded_at TIMESTAMPTZ;
ALTER TABLE team_questions ADD COLUMN reminder_count INTEGER NOT NULL DEFAULT 0;
