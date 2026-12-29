import React, { useEffect, useRef, useState } from 'react';
import { flowAudioEngine, type FlowAudioMode, type FlowAudioState } from './audio/flowAudioEngine';
import { useEngine, type Circadian } from './engine';

export const SOUNDS: readonly (readonly [FlowAudioMode, string])[] = [['off', 'Off'], ['brown', 'Brown noise'], ['rain', 'Rain'], ['binaural', 'Binaural tone']];

/** Quietens the sound for calls, finished builds and bedtime. Lives at the top, so it works on every tab. */
export function useSoundContext(): void {
  const { data: circadian } = useEngine<Circadian>('/v1/wellbeing/circadian', 60_000);
  const { data: call } = useEngine<{ in_call: boolean }>('/v1/flow/call-state', 10_000);
  const { data: build } = useEngine<{ active: boolean }>('/v1/flow/compile-shield', 5_000);
  const building = useRef(false);
  useEffect(() => { flowAudioEngine.setWindDownActive(Boolean(circadian?.windDownActive)); }, [circadian]);
  useEffect(() => { flowAudioEngine.setCallActive(Boolean(call?.in_call)); }, [call]);
  useEffect(() => {
    if (building.current && build && !build.active) flowAudioEngine.setBuildCompleted();
    building.current = Boolean(build?.active);
  }, [build]);
}

export function FocusSound() {
  const [audio, setAudio] = useState<FlowAudioState>(flowAudioEngine.getState());
  useEffect(() => flowAudioEngine.subscribe(setAudio), []);

  const state = audio.mode === 'off' ? 'Made on your laptop. No download or streaming.'
    : audio.isDucked ? (audio.duckReason === 'call' ? 'Quieter while you are on a call.' : 'Quieter because your build finished.')
    : audio.isFadingForBedtime ? 'Fading out for bedtime.'
    : audio.isMuted ? 'Muted.' : 'Playing.';
  return (
    <section className="card">
      <h2>Focus sound</h2>
      <p className="muted">{state}</p>
      <div className="segmented" role="radiogroup" aria-label="Focus sound">
        {SOUNDS.map(([mode, label]) => (
          <button key={mode} role="radio" aria-checked={audio.mode === mode} onClick={() => flowAudioEngine.setMode(mode)}>{label}</button>
        ))}
      </div>
      {audio.mode !== 'off' && (
        <div className="slider-row">
          <input type="range" className="slider" aria-label="Volume" min="0" max="1" step="0.05" value={audio.volume} onChange={(e) => flowAudioEngine.setVolume(parseFloat(e.target.value))} />
          <button className="button small" onClick={() => flowAudioEngine.setMuted(!audio.isMuted)}>{audio.isMuted ? 'Unmute' : 'Mute'}</button>
        </div>
      )}
    </section>
  );
}
