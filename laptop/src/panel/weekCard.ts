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
    ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillText(value, x, y);
  };
  ctx.fillStyle = '#0f2a22';
  ctx.fillRect(0, 0, 1080, 1080);
  text('My week in focus', 80, 140, 52, '#bfe3d2', 600);
  text(formatMinutes(facts.focus), 80, 300, 132, '#ffffff', 700);
  text('of focused work', 80, 365, 40, '#bfe3d2');

  const top = Math.max(1, ...week.days.map((day) => day.deepWorkMinutes));
  const slot = 920 / Math.max(1, week.days.length);
  week.days.forEach((day, i) => {
    const height = Math.round((day.deepWorkMinutes / top) * 300);
    ctx.fillStyle = '#5ee0a8';
    ctx.fillRect(80 + i * slot + 12, 760 - height, slot - 24, Math.max(height, 4));
    text(day.day, 80 + i * slot + 24, 805, 30, '#bfe3d2');
  });

  text(`Longest streak ${formatMinutes(facts.streak)}`, 80, 900, 40, '#ffffff', 600);
  text(`${facts.held} ${facts.held === 1 ? 'interruption' : 'interruptions'} held`, 80, 960, 40, '#ffffff', 600);
  text('Hunch', 870, 1020, 48, '#5ee0a8', 700);
  return canvas;
}
