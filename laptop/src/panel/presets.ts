/** Task names must match the `declared_session` values in core-spec/event.schema.json. */
export const PRESETS = [
  { task: 'coding', label: 'Coding', minutes: 45, tone: 'mint' },
  { task: 'studying', label: 'Studying', minutes: 25, tone: 'lavender' },
  { task: 'writing', label: 'Writing', minutes: 30, tone: 'sand' },
  { task: 'unknown', label: 'Something else', minutes: 25, tone: 'sky' },
] as const;

export type Preset = (typeof PRESETS)[number];
export const taskLabel = (task: string) => PRESETS.find((p) => p.task === task && p.task !== 'unknown')?.label ?? 'Focus';
