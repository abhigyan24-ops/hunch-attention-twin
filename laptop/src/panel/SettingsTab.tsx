import React, { useState } from 'react';
import type { SessionHistory } from '../shared/sessions';
import { formatMinutes } from './engine';
import { IS_MAC, modKey } from '../shared/platform';
import { GOALS, type Prefs, type Theme } from './prefs';

const THEMES: readonly (readonly [Theme, string])[] = [['system', IS_MAC ? 'Match macOS' : 'Match Windows'], ['light', 'Light'], ['dark', 'Dark']];
const GLOBAL = IS_MAC ? '⌃ ⌥' : 'Ctrl Alt';
const KEYS = [[modKey('K'), 'Find any action'], [modKey('1 to 4'), 'Switch tabs'], [`${GLOBAL} P`, 'Show or hide the widget'], [`${GLOBAL} D`, 'Show or hide this window']];

export function SettingsTab({ prefs, update, history, refresh }: {
  prefs: Prefs; update: (change: Partial<Prefs>) => void; history: SessionHistory | null; refresh: () => Promise<void>;
}) {
  const [confirm, setConfirm] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [notice, setNotice] = useState('');
  return (
    <div className="stack narrow">
      <section className="card">
        <h1>Appearance</h1>
        <div className="segmented" role="radiogroup" aria-label="Theme">
          {THEMES.map(([theme, label]) => (
            <button key={theme} role="radio" aria-checked={prefs.theme === theme} onClick={() => update({ theme })}>{label}</button>
          ))}
        </div>
      </section>
      <section className="card">
        <h1>Focus</h1>
        <h2>Daily goal</h2>
        <div className="segmented" role="radiogroup" aria-label="Daily goal">
          {GOALS.map((goal) => (
            <button key={goal} role="radio" aria-checked={prefs.goalMin === goal} onClick={() => update({ goalMin: goal })}>{formatMinutes(goal)}</button>
          ))}
        </div>
        <label className="check">
          <input type="checkbox" checked={history?.notify ?? true} onChange={(e) => void window.dhyan.setSessionNotify(e.target.checked).then(refresh)} />
          Tell me when a session ends
        </label>
        <label className="check">
          <input type="checkbox" checked={history?.autoStart ?? false} onChange={(e) => void window.dhyan.setAutoStart(e.target.checked).then(refresh)} />
          Start a session by itself after 10 minutes of steady work
        </label>
      </section>
      <section className="card">
        <h1>Session history</h1>
        <p className="muted">Kept only on this computer: the kind of task, the start time and the length.</p>
        {confirm ? (
          <div className="actions">
            <span>Delete all {history?.sessions.length ?? 0} sessions? This cannot be undone.</span>
            <button className="button danger" onClick={() => void window.dhyan.clearSessionHistory().then(async (ok) => { setConfirm(false); setNotice(ok ? 'Session history deleted.' : 'Could not delete the history.'); await refresh(); })}>Delete</button>
            <button className="button" onClick={() => setConfirm(false)}>Keep</button>
          </div>
        ) : (
          <button className="button" disabled={!history?.sessions.length} onClick={() => setConfirm(true)}>Delete history</button>
        )}
        <p className="notice" role="status">{notice}</p>
      </section>
      <section className="card">
        <h1>If something goes wrong</h1>
        <p className="muted">Hunch writes warnings and crashes to a file on this computer. Attach it when you report a problem, after reading it through.</p>
        <button className="button" onClick={() => void window.dhyan.openLogs()}>Open log folder</button>
      </section>
      <section className="card">
        <h1>Your data</h1>
        <p className="muted">Removes everything Hunch has stored on this computer, unpairs your phone and restarts the app. Your phone keeps its own data.</p>
        {wiping ? (
          <div className="actions">
            <span>Delete everything? This cannot be undone.</span>
            <button className="button danger" onClick={() => void window.dhyan.deleteAllData().then((ok) => { if (!ok) { setWiping(false); setNotice('Could not delete your data.'); } })}>Delete everything</button>
            <button className="button" onClick={() => setWiping(false)}>Keep</button>
          </div>
        ) : (
          <button className="button" onClick={() => setWiping(true)}>Delete all my data</button>
        )}
      </section>
      <section className="card">
        <h1>Keyboard shortcuts</h1>
        <ul className="rows">
          {KEYS.map(([key, what]) => <li key={key}><span>{what}</span><kbd>{key}</kbd></li>)}
        </ul>
      </section>
    </div>
  );
}
