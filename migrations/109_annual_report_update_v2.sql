-- Reminder template v2 of the annual report agent (openspec
-- `whatsapp-templates` and `weekly-reminder`).
--
-- annual_report_update_v2 was approved by Meta on 2026-12-17 (content type:
-- text, Hebrew, category: Utility, 2 variables, no buttons) on the platform's
-- single Twilio account shared by dev and prod, so seeding the SID here is safe
-- for both. Body copied verbatim. Only the name changed: "העוזר הדיגיטלי", as
-- in every other client message.
--
-- The former reminder (annual_report_update, HX0bd781e51fc090e1872cc2ee7e9e35de,
-- seeded by 106) is deleted: code sends the one reminder of the type.
-- Idempotent: content_sid is UNIQUE, the DELETE re-applies.

INSERT INTO wa_templates (content_sid, name, body, variable_count, agent_type, purpose)
VALUES (
  'HX97827618e19c6d15df93f4b8e606afc2',
  'annual_report_update_v2',
  $txt$שלום {{1}}, כאן העוזר הדיגיטלי של משרד רואה החשבון {{2}}.
נשמח להמשיך מהנקודה שבה עצרנו באיסוף המסמכים לדוח השנתי.
כשנוח לך — השב לי כאן שאתה מוכן, ונמשיך.$txt$,
  2,
  'annual_report_assistant',
  'reopen'
)
ON CONFLICT (content_sid) DO NOTHING;

DELETE FROM wa_templates WHERE content_sid = 'HX0bd781e51fc090e1872cc2ee7e9e35de';
