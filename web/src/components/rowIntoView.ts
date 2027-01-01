/**
 * Where a list that scrolls must stand so that one of its rows is fully
 * visible (openspec `client-list-order`: the row of the open client is shown
 * when the client is opened). Pure: the caller measures, and sets the result
 * as the `scrollTop` of the list.
 */

/** The list as it stands now. */
export interface ListView {
  /** How far the list is scrolled, in pixels. */
  scrollTop: number;
  /** The height of its visible part, in pixels. */
  height: number;
}

/** One row of the list. */
export interface RowPlace {
  /** The distance from the top of the whole list (not of its visible part) to the top of the row, in pixels. */
  top: number;
  /** The height of the row, in pixels. */
  height: number;
}

/** A measure is not exact to the pixel: a row that misses an edge by less than this counts as fully visible. */
const EDGE_TOLERANCE_PX = 1;

/**
 * The `scrollTop` that puts the row in the middle of the visible part of the
 * list, or null when the row is fully visible already and the list must not
 * move. Never below 0; the browser limits the value at the end of the list.
 */
export function scrollTopToShowRow(list: ListView, row: RowPlace): number | null {
  const visibleTop = list.scrollTop;
  const visibleBottom = list.scrollTop + list.height;
  const fullyVisible = row.top >= visibleTop - EDGE_TOLERANCE_PX && row.top + row.height <= visibleBottom + EDGE_TOLERANCE_PX;
  if (fullyVisible) return null;
  return Math.max(0, Math.round(row.top - (list.height - row.height) / 2));
}
