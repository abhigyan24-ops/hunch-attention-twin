// Connects the real VS Code extension client to the real laptop server.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { WebSocket } from 'ws';

const directory = fileURLToPath(new URL('../', import.meta.url));
const outfile = path.join(directory, 'out/test/ext-link-tests.mjs');
await build({
  stdin: {
    contents: ['./src/ingest/IngestServer', './src/ingest/endpointFile', './src/main/engineApi', './src/main/petBridge', './src/main/sidecar',
      '../vscode-ext/src/link/client.ts', '../vscode-ext/src/link/endpoint.ts', '../vscode-ext/src/link/outbox.ts', '../vscode-ext/src/clock.ts']
      .map((file) => `export * from '${file}';`).join('\n'),
    resolveDir: directory,
  },
  outfile, bundle: true, packages: 'external', format: 'esm', platform: 'node',
});
const lib = await import(pathToFileURL(outfile));
const token = 'public-test-token';

const until = async (check, label) => {
  for (let i = 0; i < 300; i++) { if (check()) return; await new Promise((r) => setTimeout(r, 10)); }
  assert.fail(`timed out: ${label}`);
};
const start = async (t, extra = {}) => {
  const server = await lib.IngestServer.start({ port: 0, token, allowedExtensionIds: [], onMessage: () => {}, ...extra });
  t.after(() => server.close());
  return server;
};
const refused = (port, options) => new Promise((resolve, reject) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ext`, options);
  ws.on('error', () => {});
  ws.on('unexpected-response', (_req, res) => { resolve(res.statusCode); ws.terminate(); });
  ws.on('open', () => { ws.terminate(); reject(Error('was accepted')); });
});
const summary = (extra = {}) => ({
  type: 'ed_summary', ts: Date.now(), durMs: 10000, focusedMs: 10000, activeMs: 8000,
  typingChars: 20, deletions: 0, undo: 0, redo: 0, pasteLike: 0, bulk: 0, saves: 1, diagErr: 0, diagWarn: 2, ...extra,
});

test('VS Code finds the app, sends rhythm once, and hears about focus and held items', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'hunch-ext-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const received = [], changes = [], heard = [];
  const server = await start(t, { onMessage: (client, m) => received.push({ client, ...m }), onConnection: (...change) => changes.push(change) });
  server.sendFocus('deep', 60000);
  server.sendDigest([{ id: 'n1', category: 'social', ts: 1 }]);

  const file = path.join(dir, '.dhyan', 'endpoint.json');
  await lib.writeEndpoint(server.port, token, file);
  const outbox = new lib.Outbox(new lib.RealClock(), { storageDir: dir });
  const client = new lib.EngineClient(outbox, { capabilities: {}, onMessage: (m) => heard.push(m) });
  t.after(() => client.stop());
  client.setEndpoint(new lib.EndpointDiscovery(file).readEndpoint());
  client.start();
  await until(() => client.getState() === 'authenticated', 'connection');
  await until(() => heard.some((m) => m.kind === 'digest'), 'digest');
  assert.equal(heard.find((m) => m.kind === 'state').focus, 'deep');

  outbox.enqueue(summary({ fileName: 'SECRET.ts', text: 'SECRET' }));
  outbox.enqueue({ type: 'ed_resume', ts: Date.now(), resumed: true, lagMs: 4200 });
  client.flushImmediate();
  await until(() => received.some((m) => m.kind === 'resume_first_edit'), 'events');
  const burst = received.find((m) => m.kind === 'edit_burst');
  assert.deepEqual([burst.editsPerMin, burst.saves, burst.errors, burst.warnings, burst.windowSec], [120, 1, 0, 2, 10]);
  assert.equal(received.find((m) => m.kind === 'vscode_state').state, 'flowing');
  assert.equal(received.find((m) => m.kind === 'resume_first_edit').delayMs, 4200);
  assert.doesNotMatch(JSON.stringify(received), /SECRET/);

  client.reconnect();
  await until(() => client.getState() === 'authenticated', 'second connection');
  client.flushBatch(0);
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(received.filter((m) => m.kind === 'edit_burst').length, 1, 'an event counts once');

  client.stop();
  await until(() => changes.at(-1)?.[1] === false, 'offline');
  await lib.removeEndpoint(file);
  await assert.rejects(fs.access(file));
});

test('the VS Code channel refuses web pages and wrong tokens, and blocks guessing', async (t) => {
  const server = await start(t);
  const headers = { Authorization: `Bearer ${token}` };
  assert.equal(await refused(server.port, { headers, origin: 'https://evil.example' }), 403);
  for (let i = 0; i < 5; i++) assert.equal(await refused(server.port, { headers: { Authorization: 'Bearer wrong' } }), 401);
  assert.equal(await refused(server.port, { headers }), 403);
});

test('the panel can reach only the listed engine routes and ordinary web links', () => {
  const ok = (method, route, body) => lib.parseEngineCall({ method, path: route, body }) !== null;
  assert.ok(ok('GET', '/v1/insights/weekly-wrapped'));
  assert.ok(ok('GET', '/v1/flow/parked-tabs?unconsumed_only=true'));
  assert.ok(ok('POST', '/whatif', {}));
  for (const route of ['/reset', '/v1/privacy/forget-today', '/v1/sync/pairing-info']) assert.equal(ok('POST', route, {}) || ok('GET', route), false);
  for (const route of ['//evil.example/', '/replay/../reset', 'http://evil.example', '/replay/a/b']) assert.equal(ok('GET', route), false);
  assert.ok(lib.isWebLink('https://example.com/a?b=1'));
  for (const url of ['file:///C:/x', 'javascript:alert(1)', 'ms-settings:', 'https://user:pass@example.com', '', null]) assert.equal(lib.isWebLink(url), false);
});

test('events wait in order while the engine is down and are sent once it answers', async (t) => {
  const batches = [];
  let up = false;
  const engine = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      if (!up) { res.writeHead(503).end(); return; }
      assert.equal(req.headers['x-hunch-token'], 'engine-token');
      batches.push(JSON.parse(body).events.map((e) => e.ts));
      res.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
    });
  });
  await new Promise((r) => engine.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => engine.close(r)));
  const manager = new lib.SidecarManager('/tmp/x', undefined, 'engine-token');
  Object.defineProperty(manager, 'baseUrl', { value: `http://127.0.0.1:${engine.address().port}` });
  for (let n = 0; n < 450; n++) manager.queueEvent({ ts: n, type: 'edit_burst', payload: { n } });
  await manager.flush();
  assert.equal(batches.length, 0);
  up = true;
  await manager.flush();
  assert.deepEqual(batches.map((b) => b.length), [200, 200, 50]);
  assert.deepEqual(batches.flat(), Array.from({ length: 450 }, (_, n) => n));
});
