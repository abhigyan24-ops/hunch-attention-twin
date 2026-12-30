// Builds docs/assets/site.css and docs/assets/icons.js from docs/index.html.
// Run after changing class names or data-lucide icons: npm ci && npm run build
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../../', import.meta.url));
const tailwind = createRequire(import.meta.url).resolve('tailwindcss/lib/cli.js');

execFileSync(process.execPath, [tailwind, '-c', 'tools/site/tailwind.config.cjs',
  '-i', 'tools/site/input.css', '-o', 'docs/assets/site.css', '--minify'], { cwd: root, stdio: 'inherit' });

const html = readFileSync(`${root}docs/index.html`, 'utf8');
const names = [...new Set([...html.matchAll(/data-lucide="([a-z0-9-]+)"/g)].map((m) => m[1]))].sort();
const ids = names.map((n) => n.split('-').map((p) => p[0].toUpperCase() + p.slice(1)).join(''));

await build({
  stdin: {
    contents: `import { createIcons, ${ids.join(', ')} } from 'lucide';
const icons = { ${ids.join(', ')} };
window.lucide = { createIcons: (options = {}) => createIcons({ ...options, icons }) };`,
    resolveDir: fileURLToPath(new URL('.', import.meta.url)),
  },
  bundle: true,
  minify: true,
  format: 'iife',
  banner: { js: '/* Lucide icons, ISC licence: see LICENSE-lucide.txt */' },
  outfile: `${root}docs/assets/icons.js`,
});
console.log(`icons.js: ${names.length} icons`);
