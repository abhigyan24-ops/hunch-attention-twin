import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const result = await build({ entryPoints: [fileURLToPath(new URL('../src/shared/modes.ts', import.meta.url))], bundle: true, format: 'cjs', write: false });
const module = { exports: {} }; new Function('module', 'exports', result.outputFiles[0].text)(module, module.exports);
const { resolveMode, isMode, MODES } = module.exports;

test('a chosen mode stays as chosen at any hour', () => {
  for (const mode of ['standard', 'deep', 'sprint', 'quiet']) assert.equal(resolveMode(mode, 23, 'coding'), mode);
});
test('auto follows the time first, then the task', () => {
  assert.equal(resolveMode('auto', 23, 'coding'), 'quiet');
  assert.equal(resolveMode('auto', 5, null), 'quiet');
  assert.equal(resolveMode('auto', 10, 'coding'), 'deep');
  assert.equal(resolveMode('auto', 10, 'studying'), 'sprint');
  assert.equal(resolveMode('auto', 10, null), 'standard');
});
test('the default mode changes nothing', () => {
  assert.deepEqual([MODES.standard.pace, MODES.standard.quiet, MODES.standard.breakMin, MODES.standard.minutes], [1, false, 0, null]);
  assert.ok(isMode('deep')); assert.ok(!isMode('toString'));
});
