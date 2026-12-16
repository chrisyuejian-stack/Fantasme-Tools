import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pubDir = path.join(root, 'public');
const distDir = path.join(root, 'dist');

async function loadEsbuild() {
  try {
    return await import('esbuild');
  } catch (err) {
    throw new Error('Missing esbuild. Run `npm install` first.\n' + err.message);
  }
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

async function main() {
  fs.rmSync(distDir, { recursive: true, force: true });
  copyDir(pubDir, distDir);

  const esbuild = await loadEsbuild();
  await esbuild.build({
    entryPoints: [path.join(root, 'src', 'index.js')],
    outfile: path.join(distDir, '_worker.js'),
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    conditions: ['worker', 'browser'],
    keepNames: true,
    minify: false,
    logLevel: 'info',
  });

  const stat = fs.statSync(path.join(distDir, '_worker.js'));
  console.log(`Built dist/_worker.js (${(stat.size / 1024).toFixed(1)} KB) and copied public/ -> dist/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
