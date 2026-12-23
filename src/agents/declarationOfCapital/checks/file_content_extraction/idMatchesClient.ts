/**
 * verify_extraction, `id_matches_client`: an id printed beside an owner of the
 * document is the id of the client or of the spouse (on file, or registered
 * from this document). Runs when an owner has a printed id and the client has
 * an id on file. On failure the text is the reason of the first owner that is
 * a stranger (ownerIdMayBeSpouse); with no such owner, it says that several
 * owners could be the spouse and no spouse name on file tells which one.
 */
export function idMatchesClient(matched: boolean, ownerFault: string | null, severalOwners: boolean): string | null {
  if (matched) return null;
  return (
    ownerFault ??
    (severalOwners
      ? 'המסמך רשום על שם כמה בעלים, ואין שם בן/בת זוג רשום שלפיו ניתן לזהות מי מהם בן/בת הזוג'
      : 'מספר תעודת הזהות במסמך אינו תואם את זה הרשום ללקוח')
  );
}
