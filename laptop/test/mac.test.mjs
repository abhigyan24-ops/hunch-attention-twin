import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { rm, mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const directory = await mkdtemp(path.join(os.tmpdir(), 'hunch-mac-'));
const outfile = path.join(directory, 'mac.mjs');
await build({ stdin: { contents: "export * from './src/adapters/ActiveWinFallback';export * from './src/normalizer/normalize';", resolveDir: fileURLToPath(new URL('..', import.meta.url)), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile });
const mac = await import(pathToFileURL(outfile).href);
test.after(() => rm(directory, { recursive: true, force: true }));

test('reads the app name from lsappinfo and drops invisible marks', () => {
  assert.equal(mac.parseMacAppName('"LSDisplayName"="Google Chrome"'), 'Google Chrome');
  assert.equal(mac.parseMacAppName('"LSDisplayName"="\u200eWhatsApp"'), 'WhatsApp');
  assert.throws(() => mac.parseMacAppName('"LSDisplayName"=[ NULL ]'), /foreground_invalid/);
});

test('macOS app names map to the same categories as their Windows programs', () => {
  assert.equal(mac.categorizeProcess('Code'), 'coding');
  assert.equal(mac.categorizeProcess('Xcode'), 'coding');
  assert.equal(mac.categorizeProcess('Some Other App'), 'unknown');
});

test('a real Mac reports its front app', { skip: process.platform !== 'darwin' }, async () => {
  const name = await mac.foregroundProcess();
  assert.match(name, /^[\w .-]{1,100}$/);
  console.log('front app:', name);
});
