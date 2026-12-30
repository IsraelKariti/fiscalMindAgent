// Packs each skill the owner gives to a person into one zip file: the skill of
// the data pages for analysis (openspec `analysis-data`; docs/analysis-data.md,
// "Giving a person the skill") and the skill of the dashboards (openspec
// `admin-dashboards`; docs/dashboards.md, "Giving a person the skill"). Run
// with `npm run pack:skill`.
//
// A zip holds its skill folder at its top level
// (fiscalmind-analysis-data/SKILL.md): claude.ai looks for the folder inside an
// uploaded zip, and unzipping it into ~/.claude/skills/ gives Claude Code the
// folder it expects.
import { createWriteStream } from 'node:fs';
import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import archiver from 'archiver';

const NAMES = ['fiscalmind-analysis-data', 'fiscalmind-dashboards'];
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'dist');

async function pack(name) {
  const folder = path.join(root, 'skills', name);
  const outFile = path.join(outDir, `${name}.zip`);
  const files = await readdir(folder);
  if (!files.includes('SKILL.md')) throw new Error(`${folder} has no SKILL.md`);

  const zip = archiver('zip', { zlib: { level: 9 } });
  const written = new Promise((resolve, reject) => {
    const out = createWriteStream(outFile);
    out.on('close', resolve);
    out.on('error', reject);
    zip.on('error', reject);
    zip.pipe(out);
  });
  zip.directory(folder, name);
  await zip.finalize();
  await written;

  console.log(`${path.relative(root, outFile)}: ${zip.pointer()} bytes, ${files.length} file(s) under ${name}/`);
}

await mkdir(outDir, { recursive: true });
for (const name of NAMES) await pack(name);
