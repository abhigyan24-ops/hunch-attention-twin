import React from 'react';
import { MODES, MODE_IDS, type ModeState } from '../shared/modes';

export function ModeCard({ mode, onSelect }: { mode: ModeState; onSelect: (id: ModeState['selected']) => void }) {
  return (
    <section className="card">
      <h2>Mode</h2>
      <div className="segmented" role="radiogroup" aria-label="Mode">
        {MODE_IDS.map((id) => (
          <button key={id} role="radio" aria-checked={mode.selected === id} onClick={() => onSelect(id)}>{MODES[id].label}</button>
        ))}
      </div>
      <p className="muted" role="status">
        {MODES[mode.selected].blurb}{mode.selected === 'auto' ? ` Now: ${MODES[mode.active].label}.` : ''}
      </p>
    </section>
  );
}
