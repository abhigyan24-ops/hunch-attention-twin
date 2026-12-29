import { useCallback, useEffect, useState } from 'react';

export type Theme = 'system' | 'light' | 'dark';
export interface Prefs { theme: Theme; goalMin: number; welcomed: boolean; seenSession: number }

export const GOALS = [60, 120, 180, 240] as const;
const KEY = 'hunch.prefs';
const DEFAULTS: Prefs = { theme: 'system', goalMin: 120, welcomed: false, seenSession: 0 };

export function parsePrefs(raw: string | null): Prefs {
  try {
    const saved = JSON.parse(raw ?? '{}') as Partial<Prefs>;
    return {
      theme: saved.theme === 'light' || saved.theme === 'dark' ? saved.theme : 'system',
      goalMin: (GOALS as readonly number[]).includes(saved.goalMin ?? 0) ? (saved.goalMin as number) : DEFAULTS.goalMin,
      welcomed: saved.welcomed === true,
      seenSession: Number.isFinite(saved.seenSession) ? (saved.seenSession as number) : 0,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

/** Display choices for this window. Nothing here affects what Hunch records. */
export function usePrefs() {
  const [prefs, setPrefs] = useState<Prefs>(() => parsePrefs(localStorage.getItem(KEY)));
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(prefs));
    if (prefs.theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = prefs.theme;
  }, [prefs]);
  const update = useCallback((change: Partial<Prefs>) => setPrefs((old) => ({ ...old, ...change })), []);
  return [prefs, update] as const;
}
