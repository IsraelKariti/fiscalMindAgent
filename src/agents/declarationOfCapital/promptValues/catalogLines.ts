import { getCatalogType } from '../catalog.js';
import type { FormResolvableRow } from '../formIntakeRules.js';

/**
 * Builds the value of {{catalog}} in the questionnaire_schema_mapping call:
 * one line per document type that is still open in the client's list, with
 * the key of the type, its item name and its description from the catalog,
 * and the papers of the type when it has papers. A type the client's list has
 * already settled gets no line.
 */
export function catalogLines(rows: FormResolvableRow[], taxYear: number): string {
  const year = String(taxYear);
  return rows
    .map((row) => {
      const t = getCatalogType(row.typeKey);
      if (!t) return `- ${row.typeKey}`;
      const name = t.nameHe.replaceAll('{{tax_year}}', year);
      const description = t.descriptionHe.replaceAll('{{tax_year}}', year);
      // The papers of the type (openspec `document-papers`): the closed list an instance's paper_key comes from.
      const papers = t.papers?.length ? `\n  ניירות (paper_key): ${t.papers.map((p) => `${p.key} = ${p.shortNameHe}`).join('; ')}` : '';
      return `- ${t.key}: ${name} — ${description}${t.multiInstance ? '' : ' (מופע יחיד)'}${papers}`;
    })
    .join('\n');
}
