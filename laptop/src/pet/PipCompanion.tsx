import React from 'react';
import type { PipBehavior } from './petStateMachine';
import { CloudSpiritCanvas, type SpiritEmotion } from './CloudSpiritCanvas';

export function PipCompanion({
  behavior,
  speechBubble,
  heldCount,
  reactionLevel = 0,
  celebrating = false,
  gaze,
  onClick,
  children
}: {
  behavior: PipBehavior | null;
  speechBubble: string | null;
  heldCount: number | null;
  reactionLevel?: number;
  celebrating?: boolean;
  gaze?: {x:number;y:number};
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
        <CloudSpiritCanvas emotion={emotion} gaze={gaze} width={130} height={105} />
      </button>
      <div className="pet-note">
        {speechBubble && (
          <p className="pip-bubble" aria-live="polite">
            {speechBubble}
          </p>
        )}
        {heldCount !== null && heldCount > 0 && <span className="held-badge">{heldCount} held</span>}
        {children}
      </div>
    </div>
  );
}
