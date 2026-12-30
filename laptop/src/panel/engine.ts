import { useCallback, useEffect, useRef, useState } from 'react';

/** Reads from the learning engine through the main process, which holds the access token. */
export async function engineGet<T>(path: string): Promise<T | null> {
  return (await window.dhyan.engineRequest({ method: 'GET', path }).catch(() => null)) as T | null;
}

export async function enginePost<T>(path: string, body: unknown): Promise<T | null> {
  return (await window.dhyan.engineRequest({ method: 'POST', path, body }).catch(() => null)) as T | null;
}

/** Polls one engine route. Keeps the last good answer when a single request fails. */
export function useEngine<T>(path: string, everyMs: number) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const active = useRef(true);
  const refresh = useCallback(async () => {
    const next = await engineGet<T>(path);
    if (active.current && next !== null) setData(next);
    if (active.current) setFailed(next === null);
    return next !== null;
  }, [path]);
  useEffect(() => {
    active.current = true;
    let timer: ReturnType<typeof setTimeout>;
    // Asks again soon while the engine is still starting, then settles to the normal pace.
    const loop = async () => {
      const ok = await refresh();
      if (active.current) timer = setTimeout(() => void loop(), ok ? everyMs : Math.min(everyMs, 3000));
    };
    void loop();
    return () => {
      active.current = false;
      clearTimeout(timer);
    };
  }, [refresh, everyMs]);
  return { data, failed, refresh };
}

export interface HumanSummary {
  calibrationStatus?: { isCalibrated: boolean; realMinutesTracked: number; minMinutesRequired: number };
  distractionForecast?: {
    typicalStreakMinutes: number | null;
    currentStreakMinutes: number;
    preDistractionShieldTrigger: boolean;
    nextHighRiskWindow: string;
    primaryTrigger: string | null;
    humanHeadline: string;
  };
  peakFocusWindow?: { windowLabel: string; humanHeadline: string };
  todayImpact?: { deepWorkMinutes: number; interruptionsBlocked: number; recommendedSessionMinutes: number; sessionReason: string };
  studyModeActive?: boolean;
  isCodingActiveRecently?: boolean;
  remainingStudyMinutes?: number;
}

export interface WeekSummary {
  totalDeepWorkMinutes: number;
  longestStreakMinutes: number;
  compileShieldSaves: number;
  tabsParkedCount: number;
  interruptionsHeld?: number;
  days: { day: string; date: string; deepWorkMinutes: number; interruptionsHeld: number }[];
}

export interface Circadian { windDownActive: boolean }

export function formatMinutes(total: number): string {
  const minutes = Math.max(0, Math.round(total));
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${Math.floor(minutes / 60)} h`;
}
