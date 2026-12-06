/** The valuation-date framing of the analyzer prompt: date-dependent documents must reflect 31.12 of the declaration year. */
export const YEAR_CONTEXT =
  'המסמכים נאספים עבור הצהרת הון ליום 31.12.{{tax_year}} (המועד הקובע). אם המסמך הוא מסמך תלוי-תאריך (כמו אישור יתרות בנק, תדפיס תיק השקעות או אישור יתרת הלוואה) והוא מתייחס במפורש למועד או לשנה אחרים - אל תקבע התאמה (matched_document_id: null). מסמכים שאינם תלויי-תאריך (כמו צילום תעודת זהות או חוזה רכישה) אינם מושפעים מכך.';

/** What the analyzer prompt says of a date-dependent list item of the declaration of capital. */
export const CAPITAL_DATE_RULE = 'תלוי-תאריך: חייב לשקף את המצב ליום 31.12.{{tax_year}}';
