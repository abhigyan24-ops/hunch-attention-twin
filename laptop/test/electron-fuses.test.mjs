import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Without these, anyone who can start Hunch.exe can use it to run their own JavaScript as Hunch.
test('the packaged app cannot be used as a plain Node or debugger', async () => {
  const config = await readFile(new URL('../electron-builder.yml', import.meta.url), 'utf8');
  const block = config.replace(/\r/g, '').match(/^electronFuses:\n((?: .*\n)+)/m)?.[1] ?? '';
  for (const [fuse, value] of [
    ['runAsNode', false],
    ['enableNodeOptionsEnvironmentVariable', false],
    ['enableNodeCliInspectArguments', false],
    ['onlyLoadAppFromAsar', true],
    ['enableEmbeddedAsarIntegrityValidation', true],
    ['resetAdHocDarwinSignature', true],
  ]) assert.match(block, new RegExp(`^  ${fuse}: ${value}$`, 'm'), fuse);
});
