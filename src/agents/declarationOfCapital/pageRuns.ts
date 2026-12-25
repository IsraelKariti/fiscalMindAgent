/**
 * Page lists as text (openspec `altshuler-file-split-by-fund`). A child file
 * cut by code may hold pages that are not one run; wherever its pages are
 * named they read as runs. Pure, no imports: the prompt, the download name and
 * the tests all use it.
 */

/**
 * A page list as runs, for a label or a file name: [1, 2, 5] reads "1-2, 5"
 * [3, 4] reads "3-4" and [6] reads "6". `joiner` separates the runs (", " in a label, "_" in
 * a file name).
 */
export function pageRunsText(pages: readonly number[], joiner = ', '): string {
  const runs: string[] = [];
  let start: number | null = null;
  let prev: number | null = null;
  const close = (): void => {
    if (start === null || prev === null) return;
    runs.push(start === prev ? String(start) : `${start}-${prev}`);
  };
  for (const n of pages) {
    if (prev !== null && n === prev + 1) {
      prev = n;
      continue;
    }
    close();
    start = n;
    prev = n;
  }
  close();
  return runs.join(joiner);
}

/** True when the pages are one run of consecutive pages in ascending order. */
export function isOneRun(pages: readonly number[]): boolean {
  return pages.every((n, i) => i === 0 || n === pages[i - 1]! + 1);
}
