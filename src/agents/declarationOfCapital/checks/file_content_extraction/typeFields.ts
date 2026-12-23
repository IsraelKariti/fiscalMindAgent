import type { TypeField } from '../../documentTypes/types.js';
import { renderTypeFieldValue, type CheckContext, type TypeFieldValue } from '../../verifyChecks.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** A production year below this is not a car on Israeli roads. */
const MIN_PLAUSIBLE_YEAR = 1950;

/**
 * verify_extraction, `type_fields`: every required field of the document type
 * was read from the file and is well formed, and at least one field of the
 * "any of" group of the type was found. Runs for a document type that declares
 * fields of its own. A date is YYYY-MM-DD; a year is between 1950 and the year
 * after the tax year; a number reaches the lower bound of its field; a text
 * fits the pattern of its field. The first field with a fault answers, and a
 * field fault answers before the "any of" group. A field may bring its own
 * text for a missing value or a wrong pattern (`missingHintHe`,
 * `patternHintHe` in the file of the document type).
 */
export function typeFields(
  read: readonly { field: TypeField; value: TypeFieldValue }[],
  ctx: Pick<CheckContext, 'taxYear'>,
  fields: readonly TypeField[],
  anyOf: readonly string[],
): string | null {
  let problem: string | null = null;
  for (const { field, value } of read) {
    if (value === null) {
      if (field.required) problem = field.missingHintHe ?? `השדה "${field.labelHe}" לא נמצא במסמך`;
    } else if (field.kind === 'date') {
      if (typeof value !== 'string' || !DATE_RE.test(value)) problem = `השדה "${field.labelHe}" אינו תאריך בפורמט YYYY-MM-DD (${value})`;
    } else if (field.kind === 'year') {
      if (typeof value !== 'number' || !Number.isInteger(value) || value < MIN_PLAUSIBLE_YEAR || value > ctx.taxYear + 1) {
        problem = `השדה "${field.labelHe}" אינו שנה סבירה (${value})`;
      }
    } else if (field.kind === 'number') {
      if (typeof value !== 'number' || !Number.isFinite(value)) problem = `השדה "${field.labelHe}" אינו מספר`;
      else if (field.min !== undefined && value < field.min) {
        problem =
          field.min === 0
            ? `השדה "${field.labelHe}" שלילי (${renderTypeFieldValue(value, field.kind)})`
            : `השדה "${field.labelHe}" קטן מ-${field.min.toLocaleString('en-US')} (${renderTypeFieldValue(value, field.kind)})`;
      }
    } else if (field.pattern && (typeof value !== 'string' || !field.pattern.test(value))) {
      problem = field.patternHintHe ?? `השדה "${field.labelHe}" אינו בפורמט הנדרש (${value})`;
    }
    if (problem) break;
  }
  if (problem === null && anyOf.length > 0 && read.every(({ field, value }) => !anyOf.includes(field.key) || value === null)) {
    const labels = anyOf.map((key) => fields.find((f) => f.key === key)?.labelHe ?? key);
    problem = `אף אחד מהשדות ${labels.map((l) => `"${l}"`).join(' / ')} לא נמצא במסמך`;
  }
  return problem;
}
