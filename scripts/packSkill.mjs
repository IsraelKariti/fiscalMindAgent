// Packs the skill of the data pages for analysis into one zip file the owner
// sends to a person (openspec `analysis-data`; docs/analysis-data.md, "Giving a
// person the skill"). Run with `npm run pack:skill`.
//
// The zip holds the skill folder at its top level
// (fiscalmind-analysis-data/SKILL.md): claude.ai looks for the folder inside an
// uploaded zip, and unzipping it into ~/.claude/skills/ gives Claude Code the
// folder it expects.
import { createWriteStream } from 'node:fs';
import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import archiver from 'archiver';

const NAME = 'fiscalmind-analysis-data';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const folder = path.join(root, 'skills', NAME);
const outDir = path.join(root, 'dist');
const outFile = path.join(outDir, `${NAME}.zip`);

const files = await readdir(folder);
if (!files.includes('SKILL.md')) throw new Error(`${folder} has no SKILL.md`);
await mkdir(outDir, { recursive: true });

const zip = archiver('zip', { zlib: { level: 9 } });
const written = new Promise((resolve, reject) => {
  const out = createWriteStream(outFile);
  out.on('close', resolve);
  out.on('error', reject);
  zip.on('error', reject);
  zip.pipe(out);
});
zip.directory(folder, NAME);
await zip.finalize();
await written;

console.log(`${path.relative(root, outFile)}: ${zip.pointer()} bytes, ${files.length} file(s) under ${NAME}/`);
