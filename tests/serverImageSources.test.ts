import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// The server image is built from src/ and scripts/ only (Dockerfile:
// `COPY src/`, `COPY scripts/`, then `tsc -p .`). A file of these two folders
// that imports from another folder (web/, tests/, evals/) compiles on a
// developer machine, where every folder exists, and breaks the image build,
// and so every deploy. A script that needs the web code belongs in tests/.

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const IN_IMAGE = ['src', 'scripts'];

function sourceFiles(folder: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) found.push(...sourceFiles(path));
    else if (/\.(ts|mts|mjs|js)$/.test(name)) found.push(path);
  }
  return found;
}

/** Every relative address a file imports: `from '...'`, `import '...'` and `import('...')`. */
function relativeImports(text: string): string[] {
  const found: string[] = [];
  const pattern = /(?:from\s*|import\s*\(\s*|import\s+)['"](\.{1,2}\/[^'"]+)['"]/g;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) found.push(match[1]!);
  return found;
}

test('a file of the server image imports only from the folders the image is built from', () => {
  const outside: string[] = [];
  for (const top of IN_IMAGE) {
    for (const file of sourceFiles(join(ROOT, top))) {
      for (const address of relativeImports(readFileSync(file, 'utf8'))) {
        const target = relative(ROOT, resolve(dirname(file), address));
        const folder = target.split(sep)[0]!;
        // package.json at the root is copied into the image too.
        if (!IN_IMAGE.includes(folder) && target !== 'package.json') outside.push(`${relative(ROOT, file)} imports ${address}`);
      }
    }
  }
  assert.deepEqual(outside, []);
});
