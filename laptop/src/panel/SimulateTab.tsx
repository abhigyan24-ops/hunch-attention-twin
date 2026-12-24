import React, { useCallback, useEffect, useState } from 'react';
import { engineGet, enginePost } from './engine';

interface Detail { notif_id: string; category: string; baseline_action: string; cf_action: string; time_saved_min: number }
interface Result { focus_minutes_saved: number; interruptions_prevented: number; notifications_held: number; notifications_total: number; details: Detail[] }
interface Replay { explanation: string; counterfactual?: { conformal_interval_90?: [number, number] } }

const ACTIONS: Record<string, string> = { ALLOW: 'shown', HOLD: 'held', DELAY: 'delayed', SILENT: 'silent', DIGEST: 'in digest' };
const word = (action: string) => ACTIONS[action] ?? action.toLowerCase();

export function SimulateTab() {
  const [strictness, setStrictness] = useState(1);
  const [result, setResult] = useState<Result | null>(null);
  const [failed, setFailed] = useState(false);
  const [category, setCategory] = useState('');
  const [replay, setReplay] = useState<{ id: string; value: Replay | null } | null>(null);

  const run = useCallback(async (multiplier: number) => {
    const reply = await enginePost<{ result: Result }>('/whatif', { threshold_multiplier: multiplier, urgency_cutoff: 0.4, horizon_hours: 24 });
    setFailed(reply === null);
    if (reply) setResult(reply.result);
  }, []);
  // Waits for the slider to settle instead of running once per step.
  useEffect(() => {
    const timer = setTimeout(() => void run(strictness), 200);
    return () => clearTimeout(timer);
  }, [run, strictness]);

  const details = result?.details ?? [];
  const categories = [...new Set(details.map((d) => d.category))].sort();
  const shown = details.filter((d) => !category || d.category === category);

  return (
    <div className="stack narrow">
      <section className="card">
        <h1>What if Hunch were stricter?</h1>
        <p className="muted">Replays notifications the engine has recorded under a different setting. Nothing on your phone changes.</p>
        {failed ? <p className="empty">The learning engine is not answering, so this cannot run right now.</p>
          : !result || result.notifications_total === 0 ? (
            <p className="empty">
              There are no notifications on this laptop to replay. Your phone keeps them to itself, so use the What-if tab in the phone app.
            </p>
          ) : (
            <>
              <label className="slider-row">
                <span>Lets more through</span>
                <input type="range" className="slider" min="0.5" max="2.5" step="0.1" value={strictness} aria-label="Threshold" onChange={(e) => setStrictness(parseFloat(e.target.value))} />
                <span>Holds more</span>
              </label>
              <dl className="facts">
                <div><dt>Focus time saved</dt><dd>{result.focus_minutes_saved} min</dd></div>
                <div><dt>Interruptions avoided</dt><dd>{result.interruptions_prevented}</dd></div>
                <div><dt>Held</dt><dd>{result.notifications_held} of {result.notifications_total}</dd></div>
              </dl>
              <p className="muted">These are simulated estimates.</p>
            </>
          )}
      </section>

      {shown.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>Each notification</h2>
            <select className="input fit" aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All categories</option>
              {categories.map((name) => <option key={name}>{name}</option>)}
            </select>
          </div>
          <ul className="rows scroll">
            {shown.map((d) => (
              <li key={d.notif_id}>
                <button
                  className="row-button"
                  aria-expanded={replay?.id === d.notif_id}
                  onClick={() => void engineGet<Replay>(`/replay/${encodeURIComponent(d.notif_id)}`).then((value) => setReplay({ id: d.notif_id, value }))}
                >
                  <span>{d.category.replace(/_/g, ' ')}</span>
                  <span className="muted">{word(d.baseline_action)} → {word(d.cf_action)}</span>
                  <span>{d.time_saved_min > 0 ? `${d.time_saved_min.toFixed(1)} min saved` : d.time_saved_min < 0 ? `${(-d.time_saved_min).toFixed(1)} min lost` : 'no change'}</span>
                </button>
                {replay?.id === d.notif_id && <p className="muted">{replay.value?.explanation ?? 'No replay is available for this one.'}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
