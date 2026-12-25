import type { ClientFile } from '../api.js';

/**
 * The pages of a child file, for its labels (openspec
 * `altshuler-file-split-by-fund`). A child cut by code from a downloaded fund
 * file may hold pages that are not one run; they read as runs, "1–2, 5".
 */

/** The runs of a page list: [1, 2, 5] reads "1–2, 5". */
export function pageRuns(pages: readonly number[]): string {
  const runs: string[] = [];
  let start: number | null = null;
  let prev: number | null = null;
  const close = (): void => {
    if (start === null || prev === null) return;
    runs.push(start === prev ? String(start) : `${start}–${prev}`);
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
  return runs.join(', ');
}

/** The texts a page label is built from; the two pairs of the i18n table. */
export interface PageTexts {
  splitPagesShort: (from: number, to: number) => string;
  splitPagesList: (runs: string) => string;
  splitChildPages: (from: number, to: number, parentName: string) => string;
  splitChildPagesList: (runs: string, parentName: string) => string;
}

/** True when the file records pages of its original. */
export function hasChildPages(file: Pick<ClientFile, 'page_from' | 'page_to'>): boolean {
  return file.page_from != null && file.page_to != null;
}

/** "עמודים 3–4", or "עמודים 1–2, 5" for a child with a page list. */
export function childPagesShort(t: PageTexts, file: Pick<ClientFile, 'page_from' | 'page_to' | 'page_list'>): string {
  if (file.page_list && file.page_list.length > 0) return t.splitPagesList(pageRuns(file.page_list));
  return t.splitPagesShort(file.page_from!, file.page_to!);
}

/** The same, followed by the name of the original. */
export function childPagesOf(t: PageTexts, file: Pick<ClientFile, 'page_from' | 'page_to' | 'page_list'>, parentName: string): string {
  if (file.page_list && file.page_list.length > 0) return t.splitChildPagesList(pageRuns(file.page_list), parentName);
  return t.splitChildPages(file.page_from!, file.page_to!, parentName);
}
