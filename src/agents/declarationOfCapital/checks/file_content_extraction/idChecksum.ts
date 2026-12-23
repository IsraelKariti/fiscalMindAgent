import { maskId } from '../../../shared/gateChecks.js';

/**
 * verify_extraction, `id_checksum`: every id number printed beside an owner of
 * the document is a real Israeli id (its check digit is right). Runs when at
 * least one owner has a printed id. The text names the first id that is not,
 * with all digits but the last three hidden.
 */
export function idChecksum(ownerIds: readonly { printedId: string; printedIdValid: boolean }[]): string | null {
  const invalid = ownerIds.find((p) => !p.printedIdValid);
  return invalid === undefined ? null : `מספר תעודת הזהות ${maskId(invalid.printedId)} המופיע במסמך אינו תקין`;
}
