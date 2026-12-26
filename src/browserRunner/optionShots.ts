import type { Locator, Page } from 'playwright';
import { debugShot } from './launch.js';
import { logger } from '../util/logger.js';

/**
 * Step pictures of the lists of choices of a reports page (openspec
 * `fetch-step-evidence`: "Every list of choices of a reports page gets a step
 * picture with its options showing").
 *
 * A list a site builds itself (Menora, Meitav, Altshuler Shaham) is drawn
 * inside the page, so its file calls debugShot() while the list is open. A
 * plain `<select>` (Harel, Migdal) is different: the browser draws its open
 * list in a window of its own, and a page screenshot never shows it. For such
 * a list shotSelectOptions() below shows the options inside the page for the
 * moment of the picture.
 */

/** The most options one picture shows; the HTML part of the step holds every option. */
export const MAX_OPTION_ROWS = 40;

/**
 * How many rows the list shows for its picture: one per option, 40 at most.
 * Never under 2: a `<select>` with a size of 1 is drawn closed. Pure.
 */
export function optionRowsToShow(optionCount: number): number {
  const count = Number.isFinite(optionCount) ? Math.floor(optionCount) : 0;
  return Math.max(2, Math.min(MAX_OPTION_ROWS, count));
}

/** What the list held before the picture, to put it back. */
interface SelectBefore {
  size: string | null;
  style: string | null;
  selectedIndex: number;
  options: number;
  /** Where the closed list sits in its window, so the open list is drawn in the same place. */
  top: number;
  left: number;
  width: number;
}

/**
 * The inline style of the open list. It is fixed at the place of the closed
 * list and above the page, so a parent that hides its overflow (a common way to
 * style a list) does not cut it, and it takes the height of its rows. Every
 * rule is `!important`: a site rule such as a fixed height must not win.
 */
export function liftStyle(at: { top: number; left: number; width: number }): string {
  return [
    'position:fixed',
    `top:${Math.round(at.top)}px`,
    `left:${Math.round(at.left)}px`,
    `width:${Math.max(1, Math.round(at.width))}px`,
    'margin:0',
    'z-index:2147483647',
    'height:auto',
    'max-height:none',
    'appearance:auto',
  ]
    .map((rule) => `${rule} !important`)
    .join(';');
}

/**
 * Records one step picture of a plain `<select>` with its options showing.
 *
 * The `size` attribute makes the browser draw every option inside the page, as
 * an open list box in the place of the closed list: these are the real options,
 * drawn by the browser. A frame that is shorter than the open list still cuts
 * it; the HTML part of the step holds every option in any case. Setting an attribute fires no `change` event, so the
 * site runs no search and the chosen option stays. After the picture the
 * attribute, the style and the chosen option are put back.
 *
 * Never throws and never picks an option: a list that is missing, or a picture
 * that fails, is logged and the download goes on. `select` may sit in a frame.
 */
export async function shotSelectOptions(page: Page, select: Locator, name: string): Promise<void> {
  const list = select.first();
  let before: SelectBefore | null = null;
  try {
    if ((await list.count()) === 0) {
      logger.warn('option picture: the list is not on the page', { name });
      return;
    }
    // No named function inside evaluate(): tsx wraps one in a helper the page does not have.
    // The project compiles without the DOM types, so the element is `any` here.
    const read = await list.evaluate((node: any) => {
      if (String(node.tagName).toLowerCase() !== 'select') return null;
      const box = node.getBoundingClientRect();
      return {
        size: node.getAttribute('size'),
        style: node.getAttribute('style'),
        selectedIndex: node.selectedIndex,
        options: node.options.length,
        top: box.top,
        left: box.left,
        width: box.width,
      };
    });
    if (!read) {
      logger.warn('option picture: the element is not a plain list', { name });
      return;
    }
    before = read;
    await list.evaluate(
      (el: any, arg) => {
        el.setAttribute('size', String(arg.rows));
        el.setAttribute('style', `${arg.style ?? ''};${arg.lift}`);
        // A list box with no chosen row would lose the chosen option: keep it.
        if (el.selectedIndex !== arg.selectedIndex) el.selectedIndex = arg.selectedIndex;
      },
      { rows: optionRowsToShow(read.options), style: read.style, lift: liftStyle(read), selectedIndex: read.selectedIndex },
    );
    await debugShot(page, name);
  } catch (err) {
    logger.warn('option picture: the options could not be shown', { name, reason: errorText(err) });
  } finally {
    if (before) await putBack(list, before, name);
  }
}

/** Puts the list back as it was; a failure is logged and nothing else. */
async function putBack(list: Locator, before: SelectBefore, name: string): Promise<void> {
  try {
    const moved = await list.evaluate((el: any, was) => {
      if (was.size === null) el.removeAttribute('size');
      else el.setAttribute('size', was.size);
      if (was.style === null) el.removeAttribute('style');
      else el.setAttribute('style', was.style);
      const changed = el.selectedIndex !== was.selectedIndex;
      if (changed) el.selectedIndex = was.selectedIndex;
      return changed;
    }, before);
    if (moved) logger.warn('option picture: the chosen option moved and was put back', { name });
  } catch (err) {
    logger.warn('option picture: the list could not be put back', { name, reason: errorText(err) });
  }
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300);
}
