// tsc compiles only .ts files; the agent prompt .md files and the PDF fonts
// (.ttf, with their license) under src/ must land next to their compiled
// modules in dist/src, which resolve them relative to import.meta.url. So must
// the source of every function that builds the value of a stage variable (the
// .ts files of a `promptValues` folder): the admin's functions tab shows that
// file as the code of the function (openspec `admin-agent-type-page`). And so
// must the file of every code check of a model answer (the .ts files of a
// `checks/<stageKey>` folder): the code checks tab shows that file as the code
// of the check (openspec `code-gates`, "Every code check is its own file").
// Runs as part of `npm run build`.
import { cpSync, statSync } from 'node:fs';
import { basename, dirname } from 'node:path';

const COPIED = ['.md', '.ttf', 'OFL.txt'];

/** A function file of a `promptValues` folder: a .ts file that sits directly in it. */
function isValueSource(source) {
  return source.endsWith('.ts') && basename(dirname(source)) === 'promptValues';
}

/** A check file: a .ts file that sits in a stage folder of a `checks` folder. */
function isCheckSource(source) {
  return source.endsWith('.ts') && basename(dirname(dirname(source))) === 'checks';
}

cpSync('src', 'dist/src', {
  recursive: true,
  filter: (source) => statSync(source).isDirectory() || COPIED.some((end) => source.endsWith(end)) || isValueSource(source) || isCheckSource(source),
});
console.log('copied the prompts, the fonts, the value function sources and the check sources of src/ into dist/src/');
