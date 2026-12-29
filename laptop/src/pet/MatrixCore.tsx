import React, { useEffect, useRef } from 'react';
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
    const minutes = Math.min(99, Math.floor(s / 60));
    const text = `${String(minutes).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    let x = 2;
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
  const [core, glow] = alert ? ['#ffe2bd', '#ff9a3d'] : ['#f2fbff', '#6fd3ff'];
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

const TASKS: Record<string, string> = { coding: 'CODE', docs: 'WRITE', learning: 'STUDY' };

export function MatrixCore({ emotion, session, held }: { emotion: SpiritEmotion; session: Session | null; held: number | null }) {
  const alert = emotion === 'DISTRACTED' || emotion === 'POUTING' || emotion === 'SURPRISED';
  const mode = alert ? 'DRIFT' : session ? 'FOCUS' : emotion === 'SLEEPY' ? 'SLEEP' : emotion === 'HAPPY' ? 'DONE' : 'READY';
  return (
    <span className={alert ? 'core core-alert' : 'core'} aria-hidden="true">
      <span className="core-bar"><i />HUNCH<b>{mode}</b></span>
      <span className="core-screen"><MatrixScreen emotion={emotion} session={session} /></span>
      <span className="core-bar core-foot">
        <span>{session ? TASKS[session.task ?? ''] ?? 'FOCUS' : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
        <b className={held ? 'core-held' : undefined}>HELD {String(Math.min(held ?? 0, 99)).padStart(2, '0')}</b>
      </span>
    </span>
  );
}
