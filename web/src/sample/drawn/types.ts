// One entry of the list of drawn permissions (openspec `visual-permissions`). See ../drawnPermissions.ts.
export interface DrawnPermission {
  /** The address of the sample (the hash) on which the place or the part is shown. */
  hash: string;
  /**
   * Places to open first, in order, when the address alone does not show the
   * part: each is the permission of a tab the sample marks as a place (a tab of
   * a client, a tab of the account settings).
   */
  open?: readonly string[];
}
