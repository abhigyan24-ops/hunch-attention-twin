import { MODES, type ActiveModeId } from '../shared/modes';
import React, { useEffect, useRef, useState } from 'react';
export type SpiritEmotion = 'CURIOUS' | 'FOCUSED' | 'HAPPY' | 'SLEEPY' | 'DISTRACTED' | 'SURPRISED' | 'POUTING';

/** Pip as a small piece of hardware: a dot matrix display that shows the timer, or a live signal when idle. */
export const COLS = 31;
export const ROWS = 11;

const GLYPHS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ':': ['0', '0', '1', '0', '1', '0', '0'],
};

export interface MatrixState {
  emotion: SpiritEmotion;
  /** Time left and share done of a running session, or null when none is running. */
  timer: { secondsLeft: number; done: number } | null;
}

/** Which lamps are lit, 0 to 1 each. Pure, so it can be tested without a screen. */
export function matrixFrame({ emotion, timer }: MatrixState, t: number): number[] {
  const frame = new Array<number>(COLS * ROWS).fill(0);
  const set = (x: number, y: number, v = 1) => {
    if (x >= 0 && x < COLS && y >= 0 && y < ROWS) frame[y * COLS + x] = Math.max(frame[y * COLS + x], v);
  };
  if (emotion === 'DISTRACTED' || emotion === 'POUTING' || emotion === 'SURPRISED') {
    // A warning mark that blinks, with brackets closing in on it.
    const on = Math.floor(t * 2) % 2 === 0 ? 1 : 0.35;
    for (let y = 1; y <= 6; y++) { set(14, y, on); set(15, y, on); set(16, y, on); }
    for (const x of [14, 15, 16]) { set(x, 8, on); set(x, 9, on); }
    const near = Math.round((Math.sin(t * 4) + 1) * 1.5);
    for (let y = 2; y <= 8; y++) { set(6 + near, y, 0.7); set(24 - near, y, 0.7); }
    for (const y of [2, 8]) { set(7 + near, y, 0.7); set(23 - near, y, 0.7); }
    return frame;
  }
  if (timer) {
    const s = Math.max(0, Math.ceil(timer.secondsLeft));
    const minutes = Math.min(999, Math.floor(s / 60));
    const text = `${String(minutes).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    // A session of 100 minutes or more needs a sixth character, which fills the display edge to edge.
    let x = text.length > 5 ? 0 : 2;
    for (const ch of text) {
      const glyph = GLYPHS[ch];
      const dim = ch === ':' && Math.floor(t) % 2 ? 0.35 : 1;
      glyph.forEach((row, y) => [...row].forEach((bit, i) => { if (bit === '1') set(x + i, y + 1, dim); }));
      x += glyph[0].length + 1;
    }
    const lit = Math.round(Math.min(1, Math.max(0, timer.done)) * COLS);
    for (let i = 0; i < COLS; i++) set(i, 10, i < lit ? 0.85 : 0.1);
    return frame;
  }
  if (emotion === 'HAPPY') {
    const tick: [number, number][] = [[10, 5], [11, 6], [12, 7], [13, 8], [14, 7], [15, 6], [16, 5], [17, 4], [18, 3], [19, 2]];
    for (const [x, y] of tick) { set(x, y); set(x + 1, y); }
    for (let i = 0; i < 14; i++) set((i * 11 + Math.floor(t * 6)) % COLS, (i * 7) % ROWS, 0.3);
    return frame;
  }
  // Idle: a signal trace. Slow and flat when resting, busier when something is going on.
  const speed = emotion === 'SLEEPY' ? 0.8 : emotion === 'FOCUSED' ? 2.2 : 3.2;
  const height = emotion === 'SLEEPY' ? 1 : emotion === 'FOCUSED' ? 2.4 : 4;
  let last = 5;
  for (let x = 0; x < COLS; x++) {
    const envelope = Math.sin((x / (COLS - 1)) * Math.PI);
    const y = Math.round(5 + Math.sin(x * 0.65 - t * speed) * Math.sin(x * 0.21 + t * 0.7) * height * envelope);
    for (let k = Math.min(last, y); k <= Math.max(last, y); k++) set(x, k, k === y ? 1 : 0.55);
    set(x, 10 - y, 0.16);
    last = y;
  }
  return frame;
}

function draw(ctx: CanvasRenderingContext2D, state: MatrixState, t: number, width: number, height: number) {
  const pitch = width / COLS;
  const alert = state.emotion === 'DISTRACTED' || state.emotion === 'POUTING' || state.emotion === 'SURPRISED';
  const mode = (typeof document === 'undefined' ? 'standard' : document.documentElement.dataset.mode ?? 'standard') as ActiveModeId;
  const [core, glow] = alert ? ['#ffe2bd', '#ff9a3d'] : mode !== 'standard' && MODES[mode] ? ['#f6f8ff', MODES[mode].lamp] : ['#f3fefc', '#75f9df'];
  ctx.clearRect(0, 0, width, height);
  matrixFrame(state, t).forEach((level, i) => {
    const x = (i % COLS + 0.5) * pitch;
    const y = (Math.floor(i / COLS) + 0.5) * pitch;
    // An unlit lamp is still visible, as on a real panel.
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#171c22';
    ctx.beginPath();
    ctx.arc(x, y, pitch * 0.36, 0, Math.PI * 2);
    ctx.fill();
    if (level <= 0) return;
    ctx.globalAlpha = level;
    ctx.shadowColor = glow;
    ctx.shadowBlur = pitch * 1.8;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, pitch * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(x, y, pitch * 0.24, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

type Session = { task?: string; startedTs: number; plannedMin: number };

/** The lamps on their own, at any width. */
export function MatrixScreen({ emotion, session, width = 155 }: { emotion: SpiritEmotion; session: Session | null; width?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const height = Math.round((width / COLS) * ROWS);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    el.width = Math.round(width * dpr);
    el.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const paint = () => {
      const total = session ? session.plannedMin * 60 : 0;
      const gone = session ? (Date.now() - session.startedTs) / 1000 : 0;
      draw(ctx, { emotion, timer: session ? { secondsLeft: total - gone, done: gone / total } : null }, still ? 0 : performance.now() / 1000, width, height);
    };
    paint();
    // Twelve frames a second looks like a hardware display and costs little on a laptop battery.
    const timer = setInterval(paint, still ? 1000 : 83);
    return () => clearInterval(timer);
  }, [emotion, session?.startedTs, session?.plannedMin, width, height]);
  return <canvas ref={canvas} aria-hidden="true" style={{ width, maxWidth: '100%', height: 'auto', aspectRatio: `${COLS} / ${ROWS}`, display: 'block' }} />;
}

/** The floating pet: a small processor whose die shows the time left, with a progress track around it. */
export function ChipPet({ emotion, session, held }: { emotion: SpiritEmotion; session: Session | null; held: number | null }) {
  const alert = emotion === 'DISTRACTED' || emotion === 'POUTING' || emotion === 'SURPRISED';
  const [, tick] = useState(0);
  const idle = !alert && !session && emotion !== 'HAPPY';
  useEffect(() => {
    // Only the idle trace needs more than one frame a second.
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setInterval(() => tick((n) => n + 1), idle && !still ? 250 : 1000);
    return () => clearInterval(timer);
  }, [idle]);

  const total = session ? session.plannedMin * 60 : 0;
  const left = session ? Math.max(0, Math.ceil(total - (Date.now() - session.startedTs) / 1000)) : 0;
  const done = session && total > 0 ? Math.min(1, Math.max(0, 1 - left / total)) : emotion === 'HAPPY' ? 1 : 0;
  const state = alert ? 'alert' : session ? 'focus' : emotion === 'HAPPY' ? 'done' : emotion === 'SLEEPY' ? 'sleep' : 'ready';
  const beat = Date.now() / 500;
  const speed = state === 'sleep' ? 0.25 : 1;
  return (
    <span className={`chip chip-${state}`} aria-hidden="true">
      <svg width="72" height="72" viewBox="0 0 72 72">
        <defs>
          <linearGradient id="chip-body" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6a7580" /><stop offset=".3" stopColor="#2a3138" /><stop offset=".75" stopColor="#14191e" /><stop offset="1" stopColor="#46505a" /></linearGradient>
        </defs>
        {[0, 90, 180, 270].map((turn) => (
          <g key={turn} transform={`rotate(${turn} 36 36)`}>
            {[0, 1, 2, 3].map((i) => <rect key={i} className="chip-pin" style={{ animationDelay: `${(turn / 90) * 0.6 + i * 0.15}s` }} x={17.4 + i * 11} y="0.5" width="4" height="7" rx="1.4" />)}
          </g>
        ))}
        <rect x="5.5" y="5.5" width="61" height="61" rx="11" fill="url(#chip-body)" stroke="#050708" />
        <rect x="6.5" y="6.5" width="59" height="59" rx="10" fill="none" stroke="#fff" strokeOpacity=".2" />
        <rect className="chip-die" x="10" y="10" width="52" height="52" rx="7" />
        <path className="chip-etch" d="M10 20H17L21 24M62 52H55L51 48M22 62V56L26 52M50 10V16L46 20" />
        <rect className="chip-track" x="13" y="13" width="46" height="46" rx="6" pathLength="100" />
        {done > 0 && <rect className="chip-progress" x="13" y="13" width="46" height="46" rx="6" pathLength="100" strokeDasharray={`${done * 100} 100`} />}
        {state === 'focus' && <>
          <text className="chip-big" x="36" y="39" {...(left >= 6000 && { textLength: 40, lengthAdjust: 'spacingAndGlyphs' })}>{String(Math.floor(left / 60)).padStart(2, '0')}</text>
          <text className="chip-small" x="36" y="52">:{String(left % 60).padStart(2, '0')}</text>
        </>}
        {state === 'alert' && <><text className="chip-big" x="36" y="39">!</text><text className="chip-small" x="36" y="52">DRIFT</text></>}
        {state === 'done' && <><path className="chip-tick" d="M25 33L33 41L48 25" /><text className="chip-small" x="36" y="52">DONE</text></>}
        {(state === 'ready' || state === 'sleep') && <>
          {Array.from({ length: 7 }, (_, i) => {
            const level = state === 'sleep' ? 1 : 1 + Math.round(Math.abs(Math.sin(beat * speed + i * 0.9) * Math.sin(i * 0.5 + 0.4)) * 3);
            return Array.from({ length: level }, (_, j) => <circle key={`${i}-${j}`} className="chip-lamp" cx={23.4 + i * 4.2} cy={39 - j * 4.6} r="1.7" />);
          })}
          <text className="chip-small" x="36" y="52">{state === 'sleep' ? 'SLEEP' : 'READY'}</text>
        </>}
      </svg>
      {Boolean(held) && <b className="chip-held">{Math.min(held ?? 0, 99)}</b>}
    </span>
  );
}
