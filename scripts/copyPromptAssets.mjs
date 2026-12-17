// tsc compiles only .ts files; the agent prompt .md files and the PDF fonts
// (.ttf, with their license) under src/ must land next to their compiled
// modules in dist/src, which resolve them relative to import.meta.url. Runs as
// part of `npm run build`.
import { cpSync, statSync } from 'node:fs';

const COPIED = ['.md', '.ttf', 'OFL.txt'];

cpSync('src', 'dist/src', {
  recursive: true,
  filter: (source) => statSync(source).isDirectory() || COPIED.some((end) => source.endsWith(end)),
});
console.log('copied the prompts and the fonts of src/ into dist/src/');
