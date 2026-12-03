-- Dedicated Anthropic API keys per accountant (openspec `accountant-anthropic-key`).
-- An accountant can have a main key and a backup key of their own. While a
-- row exists for an accountant, usable or not, no Anthropic request of that
-- accountant goes out on the generic key (ANTHROPIC_API_KEY): the cost of
-- such an accountant must be exact in Anthropic's console.
--
-- accountant_anthropic_keys:
--   slot            'main' or 'backup'; calls use main first, then backup.
--   api_key         the key, encrypted at rest (src/crypto/secretBox.ts,
--                   `enc:v1:`). Read only through
--                   src/db/queries/accountantAnthropicKeys.ts.
--   key_hint        the last 4 characters, plain: all the admin page shows.
--   created_at      when the slot was first filled; kept on a replacement.
--                   The main row's value is "since when the accountant has
--                   a dedicated key".
--   set_at          when the current key was saved; reset on a replacement.
--   rejected_at     set while the key is set aside (Anthropic refused it);
--                   no request is sent with a set-aside key but the check.
--   rejected_kind   auth | billing | quota | rate_limit | unreadable.
--   rejected_error  Anthropic's error text, capped.
--   last_checked_at the last check call on a set-aside key.
CREATE TABLE accountant_anthropic_keys (
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slot            TEXT NOT NULL CHECK (slot IN ('main', 'backup')),
  api_key         TEXT NOT NULL,
  key_hint        TEXT NOT NULL,
  set_by          UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  set_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  rejected_at     TIMESTAMPTZ,
  rejected_kind   TEXT CHECK (rejected_kind IN ('auth', 'billing', 'quota', 'rate_limit', 'unreadable')),
  rejected_error  TEXT,
  last_checked_at TIMESTAMPTZ,
  PRIMARY KEY (user_id, slot)
);

-- llm_calls.dedicated_key_hint: the last 4 characters of the dedicated key
-- the call was sent on; NULL for the generic key, another provider and
-- older rows. The partial index serves the key card's totals.
ALTER TABLE llm_calls ADD COLUMN dedicated_key_hint TEXT;
CREATE INDEX llm_calls_dedicated_key_idx ON llm_calls (user_id) WHERE dedicated_key_hint IS NOT NULL;
