-- The answers a client gave to the predefined intake questions of the agent
-- type (openspec `intake-questions`). The annual report agent asks its
-- questions in the chat and records each answer with the `record_answer`
-- planner tool: the agent's short summary, the client's own words (quote) and
-- the inbound message they come from. One row per (client, question); a later
-- answer to the same question replaces the row's answer (a correction).
-- question_key is the key of the question in the type's code
-- (src/agents/annualReport/questions.ts).
CREATE TABLE client_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  question_key TEXT NOT NULL,
  answer TEXT NOT NULL,
  quote TEXT NOT NULL,
  -- The inbound message the quote was found in (emails.id); NULL once that message is gone.
  message_id UUID NULL REFERENCES emails(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (client_id, question_key)
);
