/**
 * Classifies local PDFs with the rules of one fund site, exactly as the
 * delivery of a download does (openspec `document-fetch`), and prints what the
 * rules found. For reading a real file of a site before a mark is added, and
 * for trying a file whose trace step was a warning.
 *
 *   npm run classify-fetched -- <site> <file.pdf> [more files of the same download]
 *
 * The files given together are one download: the account rule of a site sees
 * them all. No account number is known here, so pass `--account <number>`
 * before a file to give it one. Nothing is stored and no model is called.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { CLASSIFY_MAX_PAGES, SITE_CLASSIFIERS } from '../src/agents/declarationOfCapital/documentFetch/classifiers/index.js';
import type { ClassifierFile } from '../src/agents/declarationOfCapital/documentFetch/classifiers/types.js';
import { pdfPageTexts } from '../src/agents/shared/pdfText.js';

async function main(): Promise<void> {
  const [site, ...rest] = process.argv.slice(2);
  const classify = site ? SITE_CLASSIFIERS[site] : undefined;
  if (!classify || rest.length === 0) {
    console.error(`usage: npm run classify-fetched -- <site> <file.pdf> [more files]\nsites: ${Object.keys(SITE_CLASSIFIERS).join(', ')}`);
    process.exit(1);
  }

  const names: string[] = [];
  const files: ClassifierFile[] = [];
  let account: string | null = null;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--account') {
      account = rest[++i] ?? null;
      continue;
    }
    const file = rest[i]!;
    names.push(path.basename(file));
    try {
      const read = await pdfPageTexts(readFileSync(file), CLASSIFY_MAX_PAGES);
      files.push({ pages: read.texts, pageCount: read.pageCount, accountNumber: account });
    } catch (err) {
      console.error(`${path.basename(file)}: cannot read the text (${(err as Error).message})`);
      files.push({ pages: [], pageCount: null, accountNumber: account });
    }
    account = null;
  }

  const answers = classify(files);
  for (const [i, answer] of answers.entries()) {
    console.log(`\n${names[i]}  (${files[i]!.pageCount ?? '?'} pages)`);
    for (const mark of answer.marks) {
      console.log(`  ${mark.found ? '✓' : '✗'} ${mark.key}${mark.found && mark.observed ? `: ${mark.observed}` : ''}`);
    }
    for (const page of answer.pages) {
      if (page.product) console.log(`  page ${page.page}: ${page.product}${page.titleKind ? ` (${page.titleKind}: ${page.title})` : ''}`);
    }
    if (answer.product) {
      const from = answer.decidedByFile === undefined ? '' : `  (from the account, file ${names[answer.decidedByFile]})`;
      console.log(`  → ${answer.product}${from}`);
    } else if (answer.parts) {
      console.log(`  → cut: ${answer.parts.map((p) => `${p.product} (pages ${p.pages.join(',')})`).join(' | ')}`);
    } else {
      console.log(`  → no answer: ${answer.noAnswer}`);
    }
  }
}

void main();
