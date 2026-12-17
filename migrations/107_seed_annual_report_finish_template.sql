-- Handoff template of the annual report agent (openspec `whatsapp-templates`
-- and `handoff-notice`).
--
-- annual_report_finish was created in Twilio and approved by Meta on
-- 2026-12-17 (content type: text, Hebrew, category: Utility, 3 variables:
-- client first name, tax advisor name, tax advisor email, no buttons) on the
-- platform's single Twilio account shared by dev and prod, so seeding the SID
-- here is safe for both. Body copied verbatim: the capital declaration's text
-- (084) with the annual report in place of the capital declaration. Code sends
-- it on the business morning after the collection window ended.
-- Idempotent: content_sid is UNIQUE.

INSERT INTO wa_templates (content_sid, name, body, variable_count, agent_type, purpose)
VALUES (
  'HXbc77c9281285c898fb3cc2303c4995f5',
  'annual_report_finish',
  $txt$שלום {{1}},
תקופת איסוף המסמכים לדוח השנתי כאן בוואטסאפ הסתיימה, והשיחה כאן נסגרה.
המסמכים שהתקבלו מועברים להמשך טיפול אצל יועץ/ת המס {{2}}.
לשאלות או להעברת מסמכים נוספים אפשר לפנות במייל {{3}}.
תודה רבה על שיתוף הפעולה!$txt$,
  3,
  'annual_report_assistant',
  'handoff'
)
ON CONFLICT (content_sid) DO NOTHING;
