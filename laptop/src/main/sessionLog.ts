import * as fs from 'node:fs/promises';
import path from 'node:path';
import type { DeclaredSession } from '../pet/petInputBus';
import type { SessionHistory, SessionRecord } from '../shared/sessions';

const FILE = 'sessions.json';
const KEEP = 200;

const isRecord = (r: any): r is SessionRecord =>
  Boolean(r) && typeof r.task === 'string' && typeof r.completed === 'boolean'
  && [r.startedTs, r.endedTs, r.plannedMin, r.focusedMin].every(Number.isFinite);

/** Turns a session that just stopped into a record. Under a minute is an accidental start, so it is skipped. */
export function toRecord(session: DeclaredSession, endedTs: number): SessionRecord | null {
  const elapsed = Math.floor((endedTs - session.startedTs) / 60_000);
  if (elapsed < 1) return null;
  return {
    task: session.task,
    startedTs: session.startedTs,
    endedTs: Math.min(endedTs, session.startedTs + session.plannedMin * 60_000),
    plannedMin: session.plannedMin,
    focusedMin: Math.min(elapsed, session.plannedMin),
    completed: endedTs >= session.startedTs + session.plannedMin * 60_000,
  };
}

/** Keeps the history on this computer by watching the declared session change. */
export class SessionLog {
  private current: DeclaredSession | null = null;
  private history: SessionHistory = { notify: true, sessions: [] };
  private writes: Promise<unknown> = Promise.resolve();

  constructor(private directory: string, private onComplete: (record: SessionRecord, notify: boolean) => void = () => {}, private now = Date.now) {}

  async load(): Promise<void> {
    try {
      const saved = JSON.parse(await fs.readFile(path.join(this.directory, FILE), 'utf8')) as SessionHistory;
      const sessions = Array.isArray(saved?.sessions) ? saved.sessions.filter(isRecord) : [];
      this.history = { notify: saved?.notify !== false, autoStart: saved?.autoStart === true, sessions: [...sessions, ...this.history.sessions].slice(-KEEP) };
    } catch {
      // No history yet, or an unreadable file: start empty rather than block the app.
    }
  }

  observe(next: DeclaredSession | null): void {
    const previous = this.current;
    if (previous?.startedTs === next?.startedTs) return;
    this.current = next ? { ...next } : null;
    if (!previous) return;
    const record = toRecord(previous, this.now());
    if (!record) return;
    this.history.sessions = [...this.history.sessions, record].slice(-KEEP);
    void this.save();
    // The notify setting only silences the message. A mode's break still has to start.
    if (record.completed) this.onComplete(record, this.history.notify);
  }

  /** Newest first. */
  read(): SessionHistory {
    return { notify: this.history.notify, ...(this.history.autoStart ? { autoStart: true } : {}), sessions: [...this.history.sessions].reverse() };
  }

  clear(): Promise<boolean> {
    this.history.sessions = [];
    return this.save();
  }

  setNotify(on: boolean): Promise<boolean> {
    this.history.notify = on;
    return this.save();
  }

  setAutoStart(on: boolean): Promise<boolean> {
    this.history.autoStart = on;
    return this.save();
  }

  private save(): Promise<boolean> {
    const write = this.writes.then(async () => {
      const file = path.join(this.directory, FILE);
      await fs.writeFile(`${file}.tmp`, JSON.stringify(this.history));
      await fs.rename(`${file}.tmp`, file);
      return true;
    }).catch(() => false);
    this.writes = write;
    return write;
  }
}
