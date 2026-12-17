-- Opening message v3 of the annual report agent (openspec `whatsapp-templates`,
-- change annual-report-questionnaire).
--
-- annual_report_intro_v3 holds the owner's rewritten text and was approved by
-- Meta on 2026-12-17 (content type: quick-reply, Hebrew, category: Utility, 3
-- variables: client first name, office name, tax year) on the platform's single
-- Twilio account shared by dev and prod, so seeding the SID here is safe for
-- both. Body copied verbatim. The three quick-reply buttons did not change and
-- are not part of the body:
--   "בוא נתחיל"         (id: start)
--   "אחר כך"            (id: later)
--   "אל תכינו לי דוח"   (id: decline)
--
-- The former intro (annual_report_intro, HX553f5718fad5d264b8472b14a159684a,
-- seeded by 105) is deleted: code sends the one intro of the type.
-- Idempotent: content_sid is UNIQUE, the DELETE re-applies.

INSERT INTO wa_templates (content_sid, name, body, variable_count, agent_type, purpose)
VALUES (
  'HX668c54d03f16fe2a0b84e46aeda71a24',
  'annual_report_intro_v3',
  $txt$שלום {{1}} 👋
כאן העוזר הדיגיטלי של משרד {{2}}.
אנחנו מתחילים להכין את הדוח השנתי שלך לשנת {{3}}, ולכן כל השאלות כאן מתייחסות לשנה הזו בלבד.
יש לי כמה שאלות קצרות, רובן בלחיצת כפתור, וזה ייקח בערך 3 דקות 😊$txt$,
  3,
  'annual_report_assistant',
  'intro'
)
ON CONFLICT (content_sid) DO NOTHING;

DELETE FROM wa_templates WHERE content_sid = 'HX553f5718fad5d264b8472b14a159684a';
