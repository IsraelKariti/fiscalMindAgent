-- Intro template of the annual report agent (openspec `whatsapp-templates`,
-- change annual-report-questionnaire).
--
-- annual_report_intro was created in Twilio and approved by Meta on
-- 2026-12-17 (content type: quick-reply, Hebrew, category: Utility, 4
-- variables) on the platform's single Twilio account shared by dev and prod,
-- so seeding the SID here is safe for both. Body copied verbatim. The text is
-- the office's, and it names the tax year twice: the second place is its own
-- variable, {{4}}, filled with the same year as {{3}}. The three quick-reply
-- buttons are not part of the body:
--   "בוא נתחיל"         (id: start)
--   "אחר כך"            (id: later)
--   "אל תכינו לי דוח"   (id: decline)
-- The taps are handled by annualReport/questionnaireInbound.ts.
-- Idempotent: content_sid is UNIQUE.

INSERT INTO wa_templates (content_sid, name, body, variable_count, agent_type, purpose)
VALUES (
  'HX553f5718fad5d264b8472b14a159684a',
  'annual_report_intro',
  $txt$שלום {{1}}, כאן הסוכן הדיגיטלי של משרד {{2}}. אנחנו מתחילים להכין את הדוח השנתי שלך לשנת {{3}}.
השאלון הוא אחד לכל משק הבית, כך שאם את/ה נשוי/אה, עונים כאן גם עבור בן/בת הזוג. כל השאלות מתייחסות לשנת המס {{4}}.
יש לי כמה שאלות קצרות, רובן בלחיצת כפתור, וזה ייקח בערך 3 דקות.$txt$,
  4,
  'annual_report_assistant',
  'intro'
)
ON CONFLICT (content_sid) DO NOTHING;
