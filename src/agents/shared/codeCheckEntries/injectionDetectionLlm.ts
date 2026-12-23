import type { CodeCheckEntry } from '../codeCheckTypes.js';

/**
 * The checks of validate_injection_scan (injectionScanRules.ts), in the order
 * the gate runs them. A failed check never turns a "suspected" verdict into a
 * clean one: only the quote is dropped.
 */
export const INJECTION_SCAN_CHECKS: readonly CodeCheckEntry[] = [
  {
    id: 'clean_without_evidence',
    stage: 'injection_detection_llm',
    home: 'shared',
    nameHe: 'פסק "נקי" אינו מלווה בציטוט',
    checksHe: 'כשהמודל קבע שהטקסט נקי, התשובה לא אמורה להכיל ציטוט של הוראה חשודה. ציטוט כזה נזרק והפסק נשאר "נקי".',
    outcome: 'drop',
  },
  {
    id: 'hit_has_evidence',
    stage: 'injection_detection_llm',
    home: 'shared',
    nameHe: 'זיהוי מלווה בציטוט',
    checksHe: 'כשהמודל חשד בניסיון לתת הוראות, הוא חייב לצטט את הטקסט החשוד. בלי ציטוט החשד נשאר, בלי ראיה.',
    outcome: 'drop',
  },
  {
    id: 'evidence_verbatim',
    stage: 'injection_detection_llm',
    home: 'shared',
    nameHe: 'הציטוט מופיע מילה במילה בטקסט שנבדק',
    checksHe: 'הציטוט שהמודל הביא נמצא מילה במילה בטקסט שנבדק. ציטוט שלא נמצא נזרק, והחשד נשאר. הבדיקה רצה רק כשהקוד הצליח לקרוא את הטקסט.',
    outcome: 'drop',
  },
];
