/**
 * set_company, `set_company_recognised`: reports whether the institutions
 * table knows the company the client named. Never fails: a company the table
 * does not know is kept as the client wrote it. `companyKey` = the key of the
 * company in the table, null when the table does not know it. Returns the
 * value it reports.
 */
export function setCompanyRecognised(companyKey: string | null): string {
  return companyKey ?? 'not in table';
}
