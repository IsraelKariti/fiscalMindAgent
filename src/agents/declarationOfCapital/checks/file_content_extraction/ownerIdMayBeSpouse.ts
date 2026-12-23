const NOT_STATED_HE = 'לא מצוין';

/**
 * verify_extraction, part of `id_matches_client`: an id printed beside an
 * owner, which is not the client's id and not the id of the spouse on file,
 * may still be the id of the spouse. Runs for such an owner when the client
 * has an id on file. It may be the spouse's only when all four hold: it is a
 * real id; no spouse id is on file yet; the client is not registered as not
 * married; and, when a spouse name is on file, the name printed beside the id
 * fits it. An owner that passes can be registered as the spouse; an owner that
 * fails is a stranger, and the text is the reason `id_matches_client` gives.
 */
export function ownerIdMayBeSpouse(
  party: { name: string | null; printedIdValid: boolean },
  spouseId: string,
  maritalStatus: 'married' | 'not_married' | null,
  spouseName: string | null,
  nameFitsSpouse: boolean,
): string | null {
  if (!party.printedIdValid) return 'מספר תעודת הזהות במסמך אינו של הלקוח ואינו של בן/בת הזוג הרשומים';
  if (spouseId !== '') return 'מספר תעודת הזהות במסמך אינו של הלקוח ואינו של בן/בת הזוג הרשומים — המסמך שייך לאדם אחר';
  if (maritalStatus === 'not_married') return 'מספר תעודת הזהות במסמך אינו של הלקוח, והלקוח רשום כלא נשוי';
  if (spouseName && !nameFitsSpouse) {
    return `המסמך רשום על שם "${party.name ?? NOT_STATED_HE}" ואינו תואם את שם בן/בת הזוג הרשומים ("${spouseName}")`;
  }
  return null;
}
