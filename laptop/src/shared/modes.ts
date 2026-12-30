/** Ways of working. A mode changes the session length, the nudging, the break afterwards and the lamp colour. */
export const MODES = {
  standard: { label: 'Standard', blurb: 'Your usual Hunch, with gentle nudges.', minutes: null, breakMin: 0, pace: 1, quiet: false, lamp: '#52f5cf' },
  deep: { label: 'Deep', blurb: '90 minute blocks. Nudges come sooner.', minutes: 90, breakMin: 0, pace: 0.6, quiet: false, lamp: '#a78bfa' },
  sprint: { label: 'Sprint', blurb: '25 minutes, then a 5 minute break.', minutes: 25, breakMin: 5, pace: 1, quiet: false, lamp: '#5aa8ff' },
  quiet: { label: 'Quiet', blurb: 'No nudges, and the widget fades back.', minutes: null, breakMin: 0, pace: 1, quiet: true, lamp: '#9fb4c8' },
  auto: { label: 'Auto', blurb: 'Quiet at night, Deep for coding, Sprint for studying.', minutes: null, breakMin: 0, pace: 1, quiet: false, lamp: '#52f5cf' },
} as const;

export type ModeId = keyof typeof MODES;
export type ActiveModeId = Exclude<ModeId, 'auto'>;
export interface ModeState { selected: ModeId; active: ActiveModeId }

export const MODE_IDS = Object.keys(MODES) as ModeId[];
export const isMode = (value: unknown): value is ModeId => typeof value === 'string' && (MODE_IDS as string[]).includes(value);

/** What Auto means right now. Night wins over the task, so a late session stays calm. */
export function resolveMode(selected: ModeId, hour: number, task: string | null): ActiveModeId {
  if (selected !== 'auto') return selected;
  if (hour >= 22 || hour < 6) return 'quiet';
  return task === 'coding' ? 'deep' : task === 'studying' ? 'sprint' : 'standard';
}
