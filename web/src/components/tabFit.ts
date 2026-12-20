/**
 * Which tabs fit on the workspace top line (openspec `agent-switcher`).
 *
 * All tabs show when they fit without the "more" arrow. Otherwise the longest
 * run of leading tabs that fits next to the arrow shows, and the rest go into
 * the arrow's list. The open tab is always visible: when it is not in that
 * run it takes the last visible place, pushing out as many tabs as its width
 * needs.
 */
export interface TabFitInput {
  /** Width of every tab, in tab order. */
  widths: number[];
  /** Free width of the line for the tabs and the arrow together. */
  available: number;
  /** Width of the "more" arrow button. */
  moreWidth: number;
  /** Space between two neighbours on the line. */
  gap: number;
  /** Index of the open tab; -1 when none of the tabs is open. */
  activeIndex: number;
}

/** Returns the indexes of the visible tabs, in tab order. */
export function fitTabs({ widths, available, moreWidth, gap, activeIndex }: TabFitInput): number[] {
  const count = widths.length;
  const widthOf = (i: number) => widths[i] ?? 0;
  const all = widths.map((_, i) => i);
  if (count === 0) return all;
  const total = widths.reduce((sum, width) => sum + width, 0) + gap * (count - 1);
  if (total <= available) return all;

  // The arrow takes its own width plus one gap after the last visible tab.
  const budget = available - moreWidth - gap;
  const visible: number[] = [];
  let used = 0;
  for (let i = 0; i < count; i += 1) {
    const next = used + (visible.length > 0 ? gap : 0) + widthOf(i);
    if (next > budget) break;
    visible.push(i);
    used = next;
  }

  const hasActive = activeIndex >= 0 && activeIndex < count;
  if (!hasActive || visible.includes(activeIndex)) return visible;

  // The open tab replaces the last visible one — and more, when it is wider.
  while (visible.length > 0 && used + gap + widthOf(activeIndex) > budget) {
    const dropped = visible.pop()!;
    used -= widthOf(dropped) + (visible.length > 0 ? gap : 0);
  }
  visible.push(activeIndex);
  return visible;
}
