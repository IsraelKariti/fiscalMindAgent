/**
 * verify_extraction, `co_owners`: reports the owners of an accepted document
 * who are neither the client nor the spouse. Never fails: a co-owner is
 * listed, never a reason to reject. Returns the owners it reports; none when
 * the document was accepted for nobody.
 */
export function coOwners<Owner extends { kind: string }>(owners: readonly Owner[], accepted: boolean, adoptedOwner: Owner | null): Owner[] {
  return accepted ? owners.filter((o) => o.kind === 'nobody' || (o.kind === 'adoptable' && o !== adoptedOwner)) : [];
}
