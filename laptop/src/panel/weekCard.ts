import { formatMinutes, type WeekSummary } from './engine';

/** A rough figure for getting back to a task after an interruption. Shown as an estimate, never as a measurement. */
export const MINUTES_PER_INTERRUPTION = 2;

export function weekFacts(week: WeekSummary) {
  const held = week.interruptionsHeld ?? week.days.reduce((sum, day) => sum + day.interruptionsHeld, 0);
  return { focus: week.totalDeepWorkMinutes, streak: week.longestStreakMinutes, held, saved: held * MINUTES_PER_INTERRUPTION };
}

/** A square picture of the week to share. It holds totals only: no app, file or person names. */
export function drawWeekCard(week: WeekSummary): HTMLCanvasElement {
  const facts = weekFacts(week);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1080;
  const ctx = canvas.getContext('2d')!;
  const text = (value: string, x: number, y: number, size: number, color: string, weight = 400) => {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ui-monospace, "Cascadia Mono", Consolas, monospace`;
    ctx.fillText(value, x, y);
  };
  ctx.fillStyle = '#0B0D10';
  ctx.fillRect(0, 0, 1080, 1080);
  text('My week in focus', 80, 140, 52, '#9AA5B1', 600);
  text(formatMinutes(facts.focus), 80, 300, 132, '#E8EDF2', 700);
  text('of focused work', 80, 365, 40, '#9AA5B1');

  const top = Math.max(1, ...week.days.map((day) => day.deepWorkMinutes));
  const slot = 920 / Math.max(1, week.days.length);
  week.days.forEach((day, i) => {
    const height = Math.round((day.deepWorkMinutes / top) * 300);
    ctx.fillStyle = '#93FBE6';
    ctx.fillRect(80 + i * slot + 12, 760 - height, slot - 24, Math.max(height, 4));
    text(day.day, 80 + i * slot + 24, 805, 30, '#9AA5B1');
  });

  text(`Longest streak ${formatMinutes(facts.streak)}`, 80, 900, 40, '#E8EDF2', 600);
  text(`${facts.held} ${facts.held === 1 ? 'interruption' : 'interruptions'} held`, 80, 960, 40, '#E8EDF2', 600);
  text('Hunch', 870, 1020, 48, '#93FBE6', 700);
  return canvas;
}
