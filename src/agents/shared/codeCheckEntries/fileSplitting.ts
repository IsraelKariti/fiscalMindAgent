import type { CodeCheckEntry } from '../codeCheckTypes.js';

/**
 * The checks of validate_file_split (splitFileRules.ts), in the order the gate
 * runs them. A failed check ends the list, and the file is not cut: the whole
 * file goes on to the classification as one document.
 */
export const FILE_SPLITTING_CHECKS: readonly CodeCheckEntry[] = [
  {
    id: 'document_count_within_cap',
    stage: 'file_splitting',
    home: 'engine',
    nameHe: 'מספר המסמכים שזוהו בקובץ בגבול המותר',
    checksHe: 'המודל מצא בקובץ לפחות מסמך אחד ולא יותר מ-20 מסמכים.',
    outcome: 'answer_not_used',
  },
  {
    id: 'ranges_inside_file',
    stage: 'file_splitting',
    home: 'engine',
    nameHe: 'כל טווח עמודים נמצא בתוך הקובץ',
    checksHe: 'כל טווח עמודים שהמודל הציע נמצא בתוך הקובץ, והעמוד הראשון שלו לא בא אחרי העמוד האחרון שלו.',
    outcome: 'answer_not_used',
  },
  {
    id: 'ranges_ordered_no_overlap',
    stage: 'file_splitting',
    home: 'engine',
    nameHe: 'הטווחים בסדר עולה וללא חפיפה',
    checksHe: 'טווחי העמודים באים בסדר עולה, ואין עמוד ששייך לשני טווחים.',
    outcome: 'answer_not_used',
  },
  {
    id: 'all_pages_covered',
    stage: 'file_splitting',
    home: 'engine',
    nameHe: 'כל עמוד בקובץ שייך לטווח אחד',
    checksHe: 'אין עמוד בקובץ שנשאר מחוץ לכל הטווחים, כדי שהפיצול לא יאבד עמוד.',
    outcome: 'answer_not_used',
  },
];
