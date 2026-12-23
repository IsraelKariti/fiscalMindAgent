/**
 * verify_extraction, `as_of_date`: the balances of the document refer to 31.12
 * of the tax year exactly. Runs for the document types that prove a balance
 * at the valuation date.
 */
export function asOfDate(answer: { as_of_date: string | null }, ctx: { taxYear: number }): string | null {
  const expected = `${ctx.taxYear}-12-31`;
  if (answer.as_of_date === expected) return null;
  return `המסמך מתייחס לתאריך ${answer.as_of_date ?? 'שאינו מצוין בו'} במקום ליום 31.12.${ctx.taxYear} (המועד הקובע)`;
}
