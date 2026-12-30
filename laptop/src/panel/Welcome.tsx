import React, { useEffect, useRef } from 'react';
import { MatrixScreen } from '../pet/MatrixCore';
import { formatMinutes } from './engine';
import { GOALS } from './prefs';

/** First run only. */
export function Welcome({ goalMin, onGoal, onDone }: { goalMin: number; onGoal: (min: number) => void; onDone: (connect: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  useEffect(() => { dialog.current?.showModal(); start.current?.focus(); }, []);
  return (
    <dialog ref={dialog} className="welcome" aria-labelledby="welcome-title" onClose={() => onDone(false)}>
      <div className="led-screen"><MatrixScreen emotion="CURIOUS" session={null} width={341} /></div>
      <h1 id="welcome-title">Hunch guards your focus</h1>
      <p className="muted">It notices when you are working and when you drift. It counts activity on this computer and never reads what you type.</p>
      <h2>How much focus do you want each day?</h2>
      <div className="segmented" role="radiogroup" aria-label="Daily focus goal">
        {GOALS.map((goal) => (
          <button key={goal} role="radio" aria-checked={goalMin === goal} onClick={() => onGoal(goal)}>{formatMinutes(goal)}</button>
        ))}
      </div>
      <button ref={start} className="button primary wide" onClick={() => onDone(false)}>Start using Hunch</button>
      <button className="link" onClick={() => onDone(true)}>Connect my phone and browser first</button>
    </dialog>
  );
}
