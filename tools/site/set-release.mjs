// Points every version label and download link on the website at a published release.
// Usage: node tools/site/set-release.mjs 2.0.1
import { readFileSync, writeFileSync } from 'node:fs';

const next = process.argv[2];
if (!/^\d+\.\d+\.\d+(-[a-z]+\.\d+)?$/.test(next ?? '')) {
  console.error('Usage: node tools/site/set-release.mjs <version, for example 2.0.1>');
  process.exit(1);
}
const file = new URL('../../docs/index.html', import.meta.url);
let html = readFileSync(file, 'utf8');
const current = html.match(/releases\/tag\/v([0-9][^"']*)/)?.[1];
if (!current) throw new Error('No release link found in docs/index.html');

html = html
  .replace(/Hunch-Setup-[0-9][^"'/]*?\.exe/g, `Hunch-Setup-${next}.exe`)
  .replace(/Hunch-[0-9][^"'/]*?\.apk/g, `Hunch-${next}.apk`)
  .replaceAll(`v${current}`, `v${next}`);
writeFileSync(file, html);
console.log(`Website now points at v${next} (was v${current}).`);
console.log('Still by hand: the "What\'s in this release" list, and any "Beta" wording.');
