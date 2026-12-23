import type { CollectorProfile } from '../../shared/collectorProfileTypes.js';

/**
 * Builds the value of {{document_types}} in the file_classification call: the
 * closed list of document types of the agent type, one line per type with its
 * key and its item name from the catalog, and the papers of a type that has
 * papers. The model names the type of every file from this list, also for a
 * file that fits no item of the client's list, so the code check can refuse a
 * match to an item of another type.
 */
export function documentTypesBlock(catalog: CollectorProfile['catalog'], taxYear: number): string {
  const lines = catalog.map((t) => {
    const name = t.nameHe.replaceAll('{{tax_year}}', String(taxYear));
    // The papers of the type (openspec `document-papers`): the closed list document_paper comes from.
    const papers = t.papers?.length ? `\n  ניירות (document_paper): ${t.papers.map((p) => `"${p.key}" = ${p.shortNameHe}`).join('; ')}` : '';
    return `- "${t.key}": ${name}${papers}`;
  });
  lines.push('- "other": אף אחד מהסוגים שלמעלה');
  return `סוגי המסמכים (document_type — השתמש אך ורק במפתחות אלה):\n${lines.join('\n')}\n\n- document_type: המפתח מהרשימה שמתאר מהו המסמך בפועל לפי תוכנו — בלי קשר לשאלה אם הוא נדרש. המסמך הנדרש שתתאים (matched_document_id) חייב להיות מאותו סוג.\n- document_paper: לסוג שמפורטים לו "ניירות" — מפתח הנייר שהקובץ הוא בפועל, מתוך ניירות אותו סוג בלבד (למשל נסח טאבו הוא "tabu_extract", לא "purchase_contract"). לסוג ללא ניירות, או כשהקובץ אינו אף אחד מניירות הסוג — null. שורה ברשימה שמצוין בה "נייר" מייצגת נייר אחד בלבד: קובץ שהוא נייר אחר של אותו נכס אינו תואם לה (matched_document_id: null).`;
}
