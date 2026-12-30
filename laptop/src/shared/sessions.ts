/** One finished or stopped focus session. Only a fixed task name and times are stored. */
export interface SessionRecord { task: string; startedTs: number; endedTs: number; plannedMin: number; focusedMin: number; completed: boolean }
export interface SessionHistory { notify: boolean; /** Start a session by itself after steady work. */ autoStart?: boolean; sessions: SessionRecord[] }
