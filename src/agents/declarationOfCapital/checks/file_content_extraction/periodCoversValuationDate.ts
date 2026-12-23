/**
 * verify_extraction, `period_covers_valuation_date`: the period the document
 * declares (two dates, for example of an insurance policy) contains 31.12 of
 * the tax year. Runs only when both dates were read well formed; a missing
 * date already fails `type_fields`.
 */
export function periodCoversValuationDate(from: string, to: string, ctx: { taxYear: number }): string | null {
  const expected = `${ctx.taxYear}-12-31`;
  if (from <= expected && expected <= to) return null;
  return `תקופת הפוליסה ${from} – ${to} אינה כוללת את יום 31.12.${ctx.taxYear} (המועד הקובע)`;
}
