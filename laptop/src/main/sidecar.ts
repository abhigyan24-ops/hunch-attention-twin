import {spawn, execFile, type ChildProcess} from 'node:child_process';
import {join} from 'node:path';
import {existsSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import type {CategorizedEvent} from './jsonlStore';

export function killTree(pid: number): Promise<void> {
 return new Promise(res => {
  if (process.platform === 'win32') {
   execFile('taskkill', ['/pid', String(pid), '/T', '/F'], () => res());
  } else {
   try {
    process.kill(-pid, 'SIGTERM');
   } catch {}
   res();
  }
 });
}

export interface TwinState {
 focus_depth: number;
 fatigue_p: number;
 held_count: number;
 alignment: number | null;
 lease?: {
  focus: string;
  leaseMs: number;
 };
 pet: {
  mode: string;
  opacity: number;
  emotion: string;
  threshold_multiplier: number;
 };
 ts: number;
}

/** What the engine wrote that is worth a warning: everything except its routine lines, which arrive in colour. */
export function engineProblems(output: string): string {
 return output.replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/).filter(line => line.trim() && !/^\s*INFO\b/.test(line)).join('\n').trim();
}

/** Events kept while the engine is down. At one event every few seconds this covers a couple of hours. */
const MAX_BUFFERED = 5000;
const BATCH = 200;
const MAX_RESTARTS = 5;

export type EngineStatus = 'starting' | 'ready' | 'offline' | 'port_in_use';

export class SidecarManager {
 private process: ChildProcess | null = null;
 private running = false;
 private buffer: Array<{ts: number; type: string; payload: string}> = [];
 private flushTimer: ReturnType<typeof setInterval> | null = null;
 private restartTimer: ReturnType<typeof setTimeout> | null = null;
 private leaseTimer: ReturnType<typeof setInterval> | null = null;
 private currentLeaseFocus: 'normal' | 'deep' = 'normal';
 private restarts = 0;
 private flushing = false;
 status: EngineStatus = 'offline';
 private phoneLeaseSender: ((focus: 'normal' | 'deep', leaseMs: number) => void) | null = null;
 readonly port = 8765;
 readonly baseUrl = 'http://127.0.0.1:8765';

 constructor(
  private readonly projectRoot: string,
  private readonly dbPath?: string,
  private readonly token = randomBytes(32).toString('base64url')
 ) {}

 /** Calls the engine with the access token. Resolves to null when it is down or refuses. */
 async request(method: 'GET' | 'POST', path: string, body?: unknown, timeoutMs = 5000): Promise<unknown | null> {
  try {
   const res = await fetch(`${this.baseUrl}${path}`, {
    method,
    headers: {'X-Hunch-Token': this.token, ...(body === undefined ? {} : {'Content-Type': 'application/json'})},
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
   });
   return res.ok ? await res.json() : null;
  } catch {
   return null;
  }
 }

 setPhoneLeaseSender(sender: (focus: 'normal' | 'deep', leaseMs: number) => void): void {
  this.phoneLeaseSender = sender;
 }

 async broadcastFocusLease(focus: 'normal' | 'deep', leaseMs: number): Promise<boolean> {
  // The phone and VS Code must hear about it even when the engine is down.
  this.phoneLeaseSender?.(focus, leaseMs);
  return (await this.request('POST', '/twin/lease', {focus, leaseMs}, 2000)) !== null;
 }

 updateFocusState(isFocusing: boolean): void {
  const targetFocus: 'normal' | 'deep' = isFocusing ? 'deep' : 'normal';
  if (targetFocus === 'deep') {
   if (this.currentLeaseFocus !== 'deep') {
    this.currentLeaseFocus = 'deep';
    void this.broadcastFocusLease('deep', 90000);
    if (this.leaseTimer) clearInterval(this.leaseTimer);
    this.leaseTimer = setInterval(() => {
     if (this.currentLeaseFocus === 'deep') {
      void this.broadcastFocusLease('deep', 90000);
     }
    }, 30000);
   }
  } else {
   if (this.currentLeaseFocus === 'deep') {
    this.currentLeaseFocus = 'normal';
    if (this.leaseTimer) {
     clearInterval(this.leaseTimer);
     this.leaseTimer = null;
    }
    void this.broadcastFocusLease('normal', 0);
   }
  }
 }

 engineEnv(frozen: boolean, baseEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  // HUNCH_PARENT_PID lets the engine stop by itself if this app crashes or is forced to close.
  const env: NodeJS.ProcessEnv = {...baseEnv, TWIN_TOKEN: this.token, HUNCH_PARENT_PID: String(process.pid)};
  if (this.dbPath) env.DHYAN_DB_PATH = this.dbPath;
  if (!frozen) Object.assign(env, {PYTHONPATH: this.projectRoot, PYTHONUNBUFFERED: '1'});
  return env;
 }

 /** Development only: HUNCH_PYTHON, then the project's virtual environment, then the system Python. */
 private pythonPath(): string {
  if (process.env.HUNCH_PYTHON) return process.env.HUNCH_PYTHON;
  const windows = process.platform === 'win32';
  for (const root of [join(this.projectRoot, 'engine'), this.projectRoot]) {
   const candidate = join(root, '.venv', windows ? 'Scripts/python.exe' : 'bin/python');
   if (existsSync(candidate)) return candidate;
  }
  return windows ? 'python' : 'python3';
 }

 async start(): Promise<boolean> {
  if (this.running) return true;
  this.running = true;
  this.startFlushLoop();
  return this.launch();
 }

 private async launch(): Promise<boolean> {
  this.status = 'starting';
  // An engine left over from an earlier run holds the same saved token, so it can be reused.
  if (await this.isHealthy()) {
   if (await this.request('GET', '/policy/cache')) {
    console.info('[Engine] Reusing the engine already on port', this.port);
    this.status = 'ready';
    return true;
   }
   console.warn('[Engine] Port', this.port, 'belongs to another program. Insights stay off.');
   this.status = 'port_in_use';
   return false;
  }

  const packagedDir = process.resourcesPath ? join(process.resourcesPath, 'engine') : '';
  const frozenExe = packagedDir ? join(packagedDir, process.platform === 'win32' ? 'dhyan-engine.exe' : 'dhyan-engine') : '';
  const frozen = Boolean(frozenExe && existsSync(frozenExe));
  // Outside Windows, killTree signals the engine's process group, so the engine needs one of its own.
  const ownGroup = process.platform !== 'win32';
  const child = frozen
   ? spawn(frozenExe, [], {cwd: packagedDir, env: this.engineEnv(true), stdio: ['ignore', 'ignore', 'pipe'], detached: ownGroup})
   : spawn(this.pythonPath(), ['-m', 'uvicorn', 'engine.twin.api.app:app', '--host', '127.0.0.1', '--port', String(this.port), '--no-access-log'],
     {cwd: this.projectRoot, env: this.engineEnv(false), stdio: ['ignore', 'ignore', 'pipe'], detached: ownGroup});
  this.process = child;
  child.stderr?.on('data', (d: Buffer) => {
   const text = engineProblems(d.toString());
   if (text) console.warn('[Engine]', text);
  });
  child.on('error', error => {
   console.warn('[Engine] Could not start:', error.message);
   if (this.process === child) this.onExit(child);
  });
  child.on('exit', code => {
   console.info('[Engine] Exited with code', code);
   this.onExit(child);
  });

  // A cold start on a busy laptop can take well over 8 seconds.
  for (let i = 0; i < 60 && this.running && this.process === child; i++) {
   await new Promise(r => setTimeout(r, 500));
   if (await this.isHealthy()) {
    console.info('[Engine] Ready on port', this.port);
    this.status = 'ready';
    void this.flush();
    return true;
   }
  }
  if (this.process === child) this.status = 'offline';
  return false;
 }

 /** Restarts a crashed engine, waiting longer each time and giving up after a few tries. */
 private onExit(child: ChildProcess): void {
  if (this.process !== child) return;
  this.process = null;
  this.status = 'offline';
  if (!this.running || this.restarts >= MAX_RESTARTS) return;
  const delay = 1000 * 2 ** this.restarts++;
  this.restartTimer = setTimeout(() => { if (this.running) void this.launch(); }, delay);
 }

 async isHealthy(): Promise<boolean> {
  return ((await this.request('GET', '/v1/health', undefined, 1500)) as {status?: string} | null)?.status === 'ok';
 }

 queueEvent(event: CategorizedEvent): void {
  this.buffer.push({
   ts: event.ts,
   type: event.type,
   payload: JSON.stringify(event.payload ?? {}),
  });
  if (this.buffer.length > MAX_BUFFERED) this.buffer.splice(0, this.buffer.length - MAX_BUFFERED);
  if (this.buffer.length >= 25 && this.status === 'ready') {
   void this.flush();
  }
 }

 private startFlushLoop(): void {
  if (this.flushTimer) clearInterval(this.flushTimer);
  this.flushTimer = setInterval(() => void this.flush(), 10000);
 }

 /** Sends queued events in order. A batch leaves the queue only after the engine has stored it. */
 async flush(): Promise<void> {
  if (this.flushing) return;
  this.flushing = true;
  try {
   while (this.buffer.length > 0) {
    const items = this.buffer.slice(0, BATCH);
    const reply = await this.request('POST', '/ingest/batch', {
     device_id: 'laptop',
     client_send_ts: Date.now(),
     events: items.map(it => ({device_id: 'laptop', ts: it.ts, event_type: it.type, payload: it.payload})),
    });
    if (reply === null) return;
    this.buffer.splice(0, items.length);
   }
  } finally {
   this.flushing = false;
  }
 }

 async sendFeedback(action: 'accepted' | 'dismissed', stage = 2, context = ''): Promise<void> {
  await this.request('POST', '/feedback', {action, stage, context}, 2000);
 }

 async fetchTwinState(): Promise<TwinState | null> {
  return (await this.request('GET', '/twin/state', undefined, 2000)) as TwinState | null;
 }

 async stop(): Promise<void> {
  this.running = false;
  if (this.restartTimer) clearTimeout(this.restartTimer);
  if (this.leaseTimer) {
   clearInterval(this.leaseTimer);
   this.leaseTimer = null;
  }
  if (this.currentLeaseFocus === 'deep') {
   this.currentLeaseFocus = 'normal';
   await this.broadcastFocusLease('normal', 0);
  }
  if (this.flushTimer) {
   clearInterval(this.flushTimer);
   this.flushTimer = null;
  }
  await this.flush();
  if (this.process?.pid) {
   try {
    await killTree(this.process.pid);
   } catch {
    // Already exited
   }
   this.process = null;
  }
 }
}
