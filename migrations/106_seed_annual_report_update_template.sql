-- Reminder template of the annual report agent (openspec `whatsapp-templates`
-- and `weekly-reminder`).
--
-- annual_report_update was created in Twilio and approved by Meta on
-- 2026-12-17 (content type: text, Hebrew, category: Utility, 2 variables, no
-- buttons) on the platform's single Twilio account shared by dev and prod, so
-- seeding the SID here is safe for both. Body copied verbatim. Code sends it
-- as every reminder: the weekly one and one the agent created.
-- Idempotent: content_sid is UNIQUE.

INSERT INTO wa_templates (content_sid, name, body, variable_count, agent_type, purpose)
VALUES (
  'HX0bd781e51fc090e1872cc2ee7e9e35de',
  'annual_report_update',
  $txt$שלום {{1}}, כאן הסוכן הדיגיטלי של משרד רואה החשבון {{2}}.
נשמח להמשיך מהנקודה שבה עצרנו באיסוף המסמכים לדוח השנתי.
כשנוח לך — השב לי כאן שאתה מוכן, ונמשיך.$txt$,
  2,
  'annual_report_assistant',
  'reopen'
)
ON CONFLICT (content_sid) DO NOTHING;
