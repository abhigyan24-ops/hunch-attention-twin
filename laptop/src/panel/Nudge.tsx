import React from 'react';
import { enginePost, useEngine } from './engine';

type Offer = { nudge: { id: string; arm: string; label: string } | null };

const WHY: Record<string, string> = {
  auto_quiet_shield: 'Silence your phone and close chat apps until the session ends.',
  micro_break_prompt: 'Stand up and walk for three minutes, then come back.',
  park_context_prompt: 'Write one line about your next step, so you can return to it.',
};

/** One suggestion during a session. The answer teaches Hunch which ones help. */
export function Nudge({ sessionMinutes }: { sessionMinutes: number }) {
  const { data, refresh } = useEngine<Offer>(`/v1/flow/nudge?session_minutes=${sessionMinutes}`, 60_000);
  const nudge = data?.nudge;
  if (!nudge) return null;
  const answer = async (response: 'accepted' | 'dismissed') => {
    await enginePost('/v1/flow/nudge/answer', { id: nudge.id, response });
    await refresh();
  };
  return (
    <section className="card" role="status">
      <h2>{nudge.label}</h2>
      <p className="muted">{WHY[nudge.arm]}</p>
      <div className="actions">
        <button className="button primary" onClick={() => void answer('accepted')}>Good idea</button>
        <button className="button" onClick={() => void answer('dismissed')}>Not now</button>
      </div>
    </section>
  );
}
