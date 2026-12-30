import { classifyAltshulerFiles } from './altshulerShaham.js';
import { classifyHarelFiles } from './harel.js';
import { classifyMeitavFiles } from './meitav.js';
import { classifyMenoraFiles } from './menoraMivtachim.js';
import { classifyMigdalFiles } from './migdal.js';
import { classifyPhoenixFiles } from './phoenix.js';
import type { FetchedClassifier } from './types.js';

/**
 * The classification rules of every fund site, by the id of its provider
 * (providers.ts). One file of rules per site; a site with no entry here (the
 * tax authority) is not classified.
 */
export const SITE_CLASSIFIERS: Readonly<Record<string, FetchedClassifier>> = {
  altshuler_shaham: classifyAltshulerFiles,
  harel: classifyHarelFiles,
  phoenix: classifyPhoenixFiles,
  migdal: classifyMigdalFiles,
  meitav: classifyMeitavFiles,
  menora_mivtachim: classifyMenoraFiles,
};

/** The page cap of the read of a downloaded file. A fund file has a page per account and per product. */
export const CLASSIFY_MAX_PAGES = 40;
