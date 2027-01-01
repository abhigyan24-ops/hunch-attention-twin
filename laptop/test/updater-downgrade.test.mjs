import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const directory = path.join(root, `out/test/updater-${process.pid}`);
await mkdir(directory, { recursive: true });

// electron-updater's own channel setter, so the test follows what the library really does.
const require = createRequire(import.meta.url);
const { AppUpdater } = require('electron-updater/out/AppUpdater');
const channel = Object.getOwnPropertyDescriptor(AppUpdater.prototype, 'channel');

const stubs = {
  electron: 'export const app={isPackaged:true};export class Notification{static isSupported(){return false}}',
  'electron-log': 'export default {info(){},warn(){}}',
  'electron-updater': 'export default {autoUpdater:globalThis.__updater}',
};
const outfile = path.join(directory, 'updater.mjs');
await build({
  entryPoints: [path.join(root, 'src/main/updater.ts')], bundle: true, platform: 'node', format: 'esm', outfile,
  plugins: [{ name: 'stubs', setup(b) {
    b.onResolve({ filter: /^electron(-log|-updater)?$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: stubs[a.path] }));
  } }],
});
test.after(() => rm(directory, { recursive: true, force: true }));

for (const beta of [false, true]) {
  test(`an older release is never installed over a newer one (beta: ${beta})`, { skip: process.platform === 'darwin' }, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
    const updater = { _channel: null, allowDowngrade: false, on() {}, checkForUpdates: async () => null };
    Object.defineProperty(updater, 'channel', channel);
    globalThis.__updater = updater;
    const { initAutoUpdater, disposeUpdater } = await import(`${pathToFileURL(outfile).href}?beta=${beta}`);
    initAutoUpdater({ beta, isDeepFocus: () => false, stopServices: async () => {}, onState() {}, setQuitting() {} });
    disposeUpdater();
    assert.equal(updater.channel, beta ? 'beta' : 'latest');
    assert.equal(updater.allowDowngrade, false);
  });
}
