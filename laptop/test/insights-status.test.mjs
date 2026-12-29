import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath, pathToFileURL } from 'node:url';

const outfile = fileURLToPath(new URL('../node_modules/.insights-status-test-bundle.mjs', import.meta.url));
await build({ entryPoints: [fileURLToPath(new URL('../src/panel/insightsStatus.ts', import.meta.url))], bundle: true, format: 'esm', platform: 'node', outfile });
const { insightsWaitingMessage } = await import(pathToFileURL(outfile).href);

test('a ready engine that cannot answer is reported instead of loading forever', () => {
  assert.match(insightsWaitingMessage('ready', true), /could not read your insights/);
});

test('loading is shown only before the first answer', () => {
  assert.equal(insightsWaitingMessage('ready', false), 'Loading your insights.');
  assert.equal(insightsWaitingMessage('starting', true), 'Loading your insights.');
});
