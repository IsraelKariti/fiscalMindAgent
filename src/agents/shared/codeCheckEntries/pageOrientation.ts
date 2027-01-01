import type { CodeCheckEntry } from '../codeCheckTypes.js';

/**
 * The checks of validate_page_orientation (pageOrientationRules.ts), in the
 * order the gate runs them. A failed check ends the list, and no page is
 * turned: the file goes on as it was received.
 */
export const PAGE_ORIENTATION_CHECKS: readonly CodeCheckEntry[] = [
  {
    id: 'turned_pages_inside_file',
    stage: 'page_orientation',
    home: 'engine',
    nameHe: 'כל עמוד מסובב נמצא בתוך הקובץ',
    checksHe: 'כל מספר עמוד שהמודל סימן כמסובב הוא עמוד שקיים בקובץ.',
    outcome: 'answer_not_used',
  },
  {
    id: 'turned_pages_listed_once',
    stage: 'page_orientation',
    home: 'engine',
    nameHe: 'כל עמוד מסובב מופיע פעם אחת',
    checksHe: 'אין עמוד שהמודל סימן כמסובב פעמיים, כדי שעמוד לא יקבל שני כיוונים.',
    outcome: 'answer_not_used',
  },
];
