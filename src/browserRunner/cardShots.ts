import type { Locator, Page } from 'playwright';
import { debugShot } from './launch.js';
import { logger } from '../util/logger.js';

/**
 * Step pictures of a page that shows its content as boxes (the product cards
 * of the Meitav reports page), with every box in a picture (openspec
 * `fetch-step-evidence`: "Every card of a reports page is in a step picture").
 *
 * A step picture is a picture of the whole page, so a long page is already
 * whole. Two things can still hide a box. A page may build its lower boxes
 * only when the reader scrolls to them: so the code first scrolls to the last
 * box until no new box appears. And a page may scroll inside a frame of its
 * own, so the picture of the whole page holds only what that frame shows: for
 * every box the first picture does not hold, the code scrolls to the box and
 * takes one more picture.
 */

/** The most times the code scrolls to the last box while new boxes keep appearing. */
export const MAX_LOAD_SCROLLS = 20;
/** The most pictures taken after the first one, for boxes the first one does not hold. */
export const MAX_EXTRA_PICTURES = 12;

/** Where a box sits, top and bottom, in the units of the height it is compared with. */
export interface BoxSpan {
  top: number;
  bottom: number;
}

/**
 * The boxes the picture of the whole page does not hold: a box whose bottom is
 * below the height of the page. `boxes` are in page coordinates (from the top
 * of the page, not of the window). Two pixels of slack absorb rounding. Pure.
 */
export function boxesOutsidePicture(boxes: readonly BoxSpan[], pageHeight: number): number[] {
  return boxes.flatMap((box, index) => (box.bottom > pageHeight + 2 ? [index] : []));
}

/**
 * The boxes that are whole inside the window now: top and bottom between 0 and
 * the height of the window. `boxes` are in window coordinates. Pure.
 */
export function boxesInWindow(boxes: readonly BoxSpan[], windowHeight: number): number[] {
  return boxes.flatMap((box, index) => (box.top >= -2 && box.bottom <= windowHeight + 2 ? [index] : []));
}

/**
 * Which box to scroll to next: the first box that is still outside every
 * picture taken so far, or null when every box is in a picture. Pure.
 */
export function nextBoxToShow(outside: readonly number[], shown: ReadonlySet<number>): number | null {
  return outside.find((index) => !shown.has(index)) ?? null;
}

interface Geometry {
  page: BoxSpan[];
  window: BoxSpan[];
  pageHeight: number;
  windowHeight: number;
}

/** Top and bottom of every box, in page and in window coordinates, with both heights. */
async function readGeometry(boxes: Locator): Promise<Geometry> {
  // No named function inside evaluateAll(): tsx wraps one in a helper the page does not have.
  return boxes.evaluateAll((nodes: any[]) => {
    const win = globalThis as any;
    const doc = win.document;
    const rects = nodes.map((node) => node.getBoundingClientRect());
    return {
      page: rects.map((r) => ({ top: r.top + win.scrollY, bottom: r.bottom + win.scrollY })),
      window: rects.map((r) => ({ top: r.top, bottom: r.bottom })),
      pageHeight: Math.max(doc.documentElement?.scrollHeight ?? 0, doc.body?.scrollHeight ?? 0),
      windowHeight: win.innerHeight,
    };
  });
}

/** Scrolls to the last box until no new box appears, so a page that builds boxes on scroll builds them all. */
async function loadEveryBox(page: Page, boxes: Locator): Promise<number> {
  let count = await boxes.count();
  for (let round = 0; round < MAX_LOAD_SCROLLS && count > 0; round++) {
    await boxes.nth(count - 1).scrollIntoViewIfNeeded({ timeout: 5_000 });
    await page.waitForTimeout(500);
    const now = await boxes.count();
    if (now <= count) break;
    count = now;
  }
  return count;
}

/** Puts the window back at the top of the page. */
async function scrollToTop(page: Page): Promise<void> {
  await page.evaluate(() => (globalThis as any).scrollTo(0, 0)).catch(() => undefined);
}

/**
 * Records the step picture `name` with every box of the page loaded, then one
 * picture `name-part-N` for each group of boxes the first picture does not
 * hold. Picks nothing and clicks nothing: it only scrolls.
 *
 * Never throws: the first picture is taken also when the scrolling fails, and
 * any other failure is logged and the download goes on.
 */
export async function shotEveryBox(page: Page, boxes: Locator, name: string): Promise<void> {
  let count = 0;
  try {
    count = await loadEveryBox(page, boxes);
  } catch (err) {
    logger.warn('card picture: the boxes could not be scrolled through', { name, reason: errorText(err) });
  }
  await scrollToTop(page);
  await debugShot(page, name);
  if (count === 0) return;
  try {
    const first = await readGeometry(boxes);
    const outside = boxesOutsidePicture(first.page, first.pageHeight);
    const shown = new Set<number>();
    let extra = 0;
    for (let next = nextBoxToShow(outside, shown); next !== null && extra < MAX_EXTRA_PICTURES; next = nextBoxToShow(outside, shown)) {
      await boxes.nth(next).scrollIntoViewIfNeeded({ timeout: 5_000 });
      await page.waitForTimeout(300);
      extra++;
      await debugShot(page, `${name}-part-${extra}`);
      const now = await readGeometry(boxes);
      // The box the code scrolled to counts as shown also when it is taller than the window.
      shown.add(next);
      for (const index of boxesInWindow(now.window, now.windowHeight)) shown.add(index);
    }
    logger.info('card picture: every box is in a picture', { name, boxes: first.page.length, outsideFirstPicture: outside.length, extraPictures: extra });
  } catch (err) {
    logger.warn('card picture: the boxes outside the first picture could not be pictured', { name, reason: errorText(err) });
  } finally {
    await scrollToTop(page);
  }
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300);
}
