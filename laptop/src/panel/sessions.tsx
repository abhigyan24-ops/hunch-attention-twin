import React, { useCallback, useEffect, useState } from 'react';
import type { SessionHistory, SessionRecord } from '../shared/sessions';
import { formatMinutes, type WeekSummary } from './engine';
import { taskLabel } from './presets';

export function useSessionHistory() {
  const [history, setHistory] = useState<SessionHistory | null>(null);
  const refresh = useCallback(async () => {
    const next = await window.dhyan.sessionHistory().catch(() => null);
    if (next) setHistory(next);
  }, []);
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 2000);
    return () => clearInterval(timer);
  }, [refresh]);
  return { history, refresh };
}

const when = (ts: number) => new Date(ts).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });

export function SessionList({ history }: { history: SessionHistory | null }) {
  return (
    <section className="card">
      <h2>Your sessions</h2>
      {!history?.sessions.length ? (
        <p className="muted">Finished and stopped focus sessions appear here.</p>
      ) : (
        <ul className="rows scroll">
          {history.sessions.map((s) => (
            <li key={s.startedTs}>
              <span className="grow">{taskLabel(s.task)}<small>{when(s.startedTs)}</small></span>
              <span className={s.completed ? 'state on' : 'state'}>
                {s.completed ? formatMinutes(s.focusedMin) : `${formatMinutes(s.focusedMin)} of ${formatMinutes(s.plannedMin)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Shown once after a session runs to its end. */
export function SessionDone({ record, onBreak, onClose }: { record: SessionRecord; onBreak: () => void; onClose: () => void }) {
  return (
    <section className="card done" role="status">
      <h2>You finished {formatMinutes(record.focusedMin)} of {taskLabel(record.task).toLowerCase()}</h2>
      <p className="muted">Stand up, look away from the screen, get some water.</p>
      <div className="actions">
        <button className="button primary" onClick={onBreak}>Take a 15 minute break</button>
        <button className="button" onClick={onClose}>Done</button>
      </div>
    </section>
  );
}

export function GoalCard({ todayMin, goalMin, week }: { todayMin: number | null; goalMin: number; week: WeekSummary | null }) {
  const done = todayMin ?? 0;
  const share = Math.min(1, done / goalMin);
  const reached = share >= 1;
  const daysMet = week?.days.filter((d) => d.deepWorkMinutes >= goalMin).length ?? 0;
  return (
    <section className={reached ? 'card goal reached' : 'card goal'}>
      <svg viewBox="0 0 80 80" role="img" aria-label={`${Math.round(share * 100)}% of today's goal`}>
        <circle cx="40" cy="40" r="33" pathLength="100" />
        {share > 0 && <circle className="fill" cx="40" cy="40" r="33" pathLength="100" strokeDasharray={`${share * 100} 100`} />}
      </svg>
      <div>
        <h2>{todayMin === null ? 'No focus yet today' : `${formatMinutes(done)} focused today`}</h2>
        <p className="muted">{reached ? 'You reached today’s goal.' : `${formatMinutes(goalMin - done)} left of your ${formatMinutes(goalMin)} goal.`}</p>
        {daysMet > 0 && <p className="muted">Goal reached on {daysMet} of the last 7 days.</p>}
      </div>
    </section>
  );
}
