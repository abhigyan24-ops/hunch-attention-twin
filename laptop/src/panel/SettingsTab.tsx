import React, { useState } from 'react';
import type { SessionHistory } from '../shared/sessions';
import { formatMinutes } from './engine';
import { GOALS, type Prefs, type Theme } from './prefs';

const THEMES: readonly (readonly [Theme, string])[] = [['system', 'Match Windows'], ['light', 'Light'], ['dark', 'Dark']];
const KEYS = [['Ctrl K', 'Find any action'], ['Ctrl 1 to 4', 'Switch tabs'], ['Ctrl Alt P', 'Show or hide the widget'], ['Ctrl Alt D', 'Show or hide this window']];

export function SettingsTab({ prefs, update, history, refresh }: {
  prefs: Prefs; update: (change: Partial<Prefs>) => void; history: SessionHistory | null; refresh: () => Promise<void>;
}) {
  const [confirm, setConfirm] = useState(false);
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
        <h1>Keyboard shortcuts</h1>
        <ul className="rows">
          {KEYS.map(([key, what]) => <li key={key}><span>{what}</span><kbd>{key}</kbd></li>)}
        </ul>
      </section>
    </div>
  );
}
