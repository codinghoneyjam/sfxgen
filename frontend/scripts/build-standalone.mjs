/**
 * Builds the app and inlines every asset into one self-contained HTML file.
 *
 * Output:
 *   frontend/dist/cybersfx-mk-vii.html
 *   <project root>/CYBERSFX-MK-VII.html   <- double-click this
 *
 * The result needs no server and no Node.js at runtime.
 */
import { copyFileSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(frontendDir, 'dist');
const viteCli = [
  path.join(frontendDir, 'node_modules', 'vite', 'bin', 'vite.js'),
  path.join(frontendDir, '..', 'node_modules', 'vite', 'bin', 'vite.js'),
].find((candidate) => existsSync(candidate));

if (!viteCli) {
  console.error('[CYBERSFX] vite not found. Run: npm install');
  process.exit(1);
}

console.log('[CYBERSFX] 1/2 building web bundle...');
const build = spawnSync(process.execPath, [viteCli, 'build'], {
  cwd: frontendDir,
  stdio: 'inherit',
});
if (build.error) {
  console.error(build.error);
  process.exit(1);
}
if (build.status !== 0) {
  process.exit(build.status ?? 1);
}

console.log('[CYBERSFX] 2/2 inlining assets into a single HTML file...');
const htmlPath = path.join(distDir, 'index.html');
let html = readFileSync(htmlPath, 'utf8');

const inlineLocalFile = (href) => {
  const clean = href.replace(/^\.?\//, '').split('?')[0];
  return readFileSync(path.join(distDir, clean), 'utf8');
};

// <link rel="stylesheet" href="./assets/index-xxx.css">
html = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*>/gi, (tag) => {
  const href = tag.match(/href="([^"]+)"/i)?.[1];
  if (!href || /^https?:/i.test(href)) return tag;
  const css = inlineLocalFile(href).replace(/<\/style/gi, '<\\/style');
  return `<style>\n${css}\n</style>`;
});

// <script type="module" src="./assets/index-xxx.js"></script>
html = html.replace(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/gi, (tag, src) => {
  if (/^https?:/i.test(src)) return tag;
  const js = inlineLocalFile(src).replace(/<\/script/gi, '<\\/script');
  return `<script type="module">\n${js}\n</script>`;
});

// Any remaining local asset references would break on file://.
const leftovers = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/gi)].map((match) => match[1]);
if (leftovers.length > 0) {
  console.warn('[CYBERSFX] warning: unresolved local assets:', leftovers.join(', '));
}

const banner = `<!-- CYBERSFX MK-VII — self-contained build. Open directly in a browser. -->\n`;
const output = banner + html;

const distOutput = path.join(distDir, 'cybersfx-mk-vii.html');
const rootOutput = path.join(frontendDir, '..', 'CYBERSFX-MK-VII.html');
writeFileSync(distOutput, output, 'utf8');
copyFileSync(distOutput, rootOutput);

const sizeMb = (Buffer.byteLength(output, 'utf8') / (1024 * 1024)).toFixed(2);
console.log(`[CYBERSFX] done: ${rootOutput} (${sizeMb} MB)`);
