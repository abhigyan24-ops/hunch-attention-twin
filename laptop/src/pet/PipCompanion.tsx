import React from 'react';
import type { PipBehavior } from './petStateMachine';
import type { SpiritEmotion } from './CloudSpiritCanvas';
import { MatrixCore } from './MatrixCore';

export function PipCompanion({
  behavior,
  speechBubble,
  heldCount,
  reactionLevel = 0,
  celebrating = false,
  session,
  onClick,
  children
}: {
  behavior: PipBehavior | null;
  speechBubble: string | null;
  heldCount: number | null;
  reactionLevel?: number;
  celebrating?: boolean;
  session: { startedTs: number; plannedMin: number } | null;
  onClick: () => void;
  children?: React.ReactNode;
}) {
  const emotion: SpiritEmotion = (() => {
    if(celebrating)return 'HAPPY';
    if(reactionLevel>=4)return 'POUTING';
    if(reactionLevel>=3)return 'SURPRISED';
    if(reactionLevel===1)return 'FOCUSED';
    switch (behavior) {
      case 'deep_focus':
        return 'FOCUSED';
      case 'recovering':
      case 'second_screen_overlap':
        return 'HAPPY';
      case 'distracted':
        return 'DISTRACTED';
      case 'fatigued':
      case 'drifting':
        return 'SLEEPY';
      default:
        return 'CURIOUS';
    }
  })();

  return (
    <div className="pip-container" data-behavior={behavior ?? 'neutral'} data-level={reactionLevel}>
      <button
        className={`pip-avatar pip-${behavior ?? 'neutral'}`}
        aria-label="Open Hunch"
        onClick={onClick}
        style={{ background: 'transparent', border: 'none', padding: 0 }}
      >
        <MatrixCore emotion={emotion} session={session} held={heldCount} />
      </button>
      <div className="pet-note">
        {speechBubble && (
          <p className="pip-bubble" aria-live="polite">
            {speechBubble}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
