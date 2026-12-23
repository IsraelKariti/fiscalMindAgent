const NOT_STATED_HE = 'לא מצוין';

/**
 * verify_extraction, `subject`: at least one owner of the document is the
 * client or the spouse on file (by id or by name), or is adopted as the spouse
 * now. Runs for the document types that must be the client's own. Other
 * owners of an accepted document are co-owners and never a reason to reject.
 * The text names the owners, and says whether an id or only the name differs.
 */
export function subject(
  owners: readonly { party: { name: string | null }; reason: string | null }[],
  matched: boolean,
  spouseName: string | null,
): string | null {
  if (owners.length === 0) return 'שם בעל המסמך אינו מופיע במסמך ולא ניתן לוודא שהוא שייך ללקוח';
  if (matched) return null;
  const contradicted = owners.find((o) => o.reason !== null);
  const named = owners.map((o) => o.party.name ?? NOT_STATED_HE).join(', ');
  return contradicted
    ? `המסמך רשום על שם "${named}" עם תעודת זהות שאינה של הלקוח ואינה של בן/בת הזוג`
    : `המסמך רשום על שם "${named}" ואינו תואם את שם הלקוח${spouseName ? ' או את שם בן/בת הזוג' : ''}`;
}
