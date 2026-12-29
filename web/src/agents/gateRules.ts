// The decisions of `Gate`, with no browser or React import, so a unit test can
// load them (tests/gate.test.ts). openspec `visual-permissions`.

/**
 * Whether the normal app shows an element that a permission decides: the
 * viewer holds `permission`, or at least one of `anyOf`. A gate that names
 * neither shows its element.
 */
export function gateShows(can: (key: string) => boolean, permission?: string, anyOf?: readonly string[]): boolean {
  if (permission !== undefined) return can(permission);
  if (anyOf !== undefined) return anyOf.some(can);
  return true;
}

/** How the sample of the app draws a gate. */
export type SampleMark = 'held' | 'off' | 'none';

/**
 * The mark of a gate in the sample: `held` (the element's own look and a purple
 * frame), `off` (grey with a broken line), or `none` for a gate of several
 * permissions, which is drawn as it is and is no control.
 */
export function sampleMark(held: ReadonlySet<string>, fullAdmin: boolean, permission?: string): SampleMark {
  if (permission === undefined) return 'none';
  return fullAdmin || held.has(permission) ? 'held' : 'off';
}

/** Whether a press on a part of the sample switches its permission: only one permission, only a part, and only when the viewer may change the person's access. */
export function sampleToggles(kind: 'part' | 'place', editable: boolean, fullAdmin: boolean, permission?: string): boolean {
  return permission !== undefined && kind === 'part' && editable && !fullAdmin;
}
