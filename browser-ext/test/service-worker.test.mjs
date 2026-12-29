import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { createEngineBridge, pairWithApp } from '../service-worker.js';

const read = (name) => readFile(new URL(`../${name}`, import.meta.url), 'utf8');

test('manifest loads the worker as a module and names only files that exist', async () => {
  const manifest = JSON.parse(await read('manifest.json'));
  assert.equal(manifest.background.type, 'module');
  const files = [manifest.background.service_worker, manifest.options_ui.page, ...manifest.content_scripts[0].js, 'options.js', 'domain-classifier.js'];
  for (const file of files) await access(new URL(`../${file}`, import.meta.url));
  const workflow = await readFile(new URL('../../.github/workflows/release.yml', import.meta.url), 'utf8');
  const zip = workflow.split('\n').find((line) => line.includes('cd browser-ext && zip'));
  for (const file of files) assert.ok(zip.includes(file), `release zip is missing ${file}`);
});

test('a page never learns the token, and a failed save is reported as failed', async () => {
  const calls = [];
  let online = true;
  const bridge = createEngineBridge({
    getToken: async () => 'secret-token',
    fetchImpl: async (url, init) => {
      calls.push([url, init]);
      if (!online) throw new Error('offline');
      return { ok: true, json: async () => ({ isCodingActiveRecently: true, studyModeActive: false, activeWorkspace: 'hunch' }) };
    }
  });
  const page = await bridge.classify({ url: 'https://x.com/home', title: '' });
  assert.deepEqual(page, { verdict: 'PURE_SOCIAL_DRIFT', coding: true, workspace: 'hunch' });
  assert.equal(calls[0][1].headers['X-Hunch-Token'], 'secret-token');
  assert.doesNotMatch(JSON.stringify(page), /secret/);
  assert.deepEqual(await bridge.study(), { ok: true });
  assert.equal(JSON.parse(calls.at(-1)[1].body).durationMinutes, 60);
  online = false;
  assert.deepEqual(await bridge.park({ url: 'https://x.com/home', title: 'x' }), { ok: false });
});

test('connecting by itself shows the code and ends with a token, a refusal or nothing', async () => {
  const run = (replies) => {
    const codes = [];
    let socket;
    const result = pairWithApp({
      createSocket: (url) => {
        assert.equal(url, 'ws://127.0.0.1:47821/pair');
        socket = { readyState: 1, send() {} };
        setTimeout(() => {
          for (const reply of replies) socket.onmessage({ data: JSON.stringify(reply) });
          socket.onclose();
        });
        return socket;
      },
      onCode: (code) => codes.push(code)
    });
    return result.then((value) => [value, codes]);
  };
  assert.deepEqual(await run([{ kind: 'pair_code', code: '0042' }, { kind: 'paired', token: 't' }]), ['t', ['0042']]);
  assert.deepEqual(await run([{ kind: 'denied' }]), ['denied', []]);
  assert.deepEqual(await run([]), [null, []]);
});
