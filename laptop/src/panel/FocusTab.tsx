import React, { useEffect, useRef, useState } from 'react';
import { Nudge } from './Nudge';
import { MatrixScreen, type SpiritEmotion } from '../pet/MatrixCore';
import type { UiSnapshot } from '../shared/ui';
import type { PetView } from '../pet/petStateMachine';
import { FocusSound } from './FocusSound';
import { PRESETS, taskLabel } from './presets';
import { ModeCard } from './ModeCard';
import { MODES, resolveMode, type ModeId } from '../shared/modes';
import { GoalCard, SessionDone } from './sessions';
import type { SessionRecord } from '../shared/sessions';
import { formatMinutes, useEngine, type HumanSummary, type WeekSummary } from './engine';

const MIN = 5;
const MAX = 180;
const clamp = (value: number) => Math.max(MIN, Math.min(MAX, Math.round(value / 5) * 5));

function Dial({ minutes, onChange }: { minutes: number; onChange: (value: number) => void }) {
  const ticks = useRef<HTMLDivElement>(null);
  const fromPointer = (event: React.PointerEvent) => {
    const box = ticks.current?.getBoundingClientRect();
    if (box) onChange(clamp(((event.clientX - box.left) / box.width) * MAX));
  };
  const steps: Record<string, number> = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 15, PageDown: -15 };
  return (
    <div
      className="dial"
      role="slider"
      tabIndex={0}
      aria-label="Session length"
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      aria-valuenow={minutes}
      aria-valuetext={formatMinutes(minutes)}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); fromPointer(e); }}
      onPointerMove={(e) => { if (e.buttons === 1) fromPointer(e); }}
      onKeyDown={(e) => {
        const next = e.key === 'Home' ? MIN : e.key === 'End' ? MAX : e.key in steps ? minutes + steps[e.key] : null;
        if (next === null) return;
        e.preventDefault();
        onChange(clamp(next));
      }}
    >
      <div className="dial-readout">{String(minutes).padStart(3, '0')}<span>min</span></div>
      <div className="dial-ticks" ref={ticks} aria-hidden="true">
        {Array.from({ length: MAX / 5 }, (_, i) => <i key={i} className={(i + 1) * 5 <= minutes ? 'on' : (i + 1) % 6 === 0 ? 'hour' : ''} />)}
      </div>
    </div>
  );
}

function petStatus(pet: PetView | undefined, unavailable: boolean): string {
  if (unavailable || !pet) return 'Hunch is not responding. Try restarting it.';
  switch (pet.availability) {
    case 'active':
      return pet.behavior === 'deep_focus' ? 'You are in focused work.'
        : pet.behavior === 'drifting' ? 'You seem stuck or drifting.'
        : pet.behavior === 'distracted' ? 'You look distracted.'
        : pet.behavior === 'fatigued' ? 'You look tired.'
        : 'Watching quietly.';
    case 'offline': return 'Activity tracking stopped. Hunch is trying to reconnect.';
    case 'no_data':
    case 'unknown':
    case 'stale': return 'Waiting for some activity.';
    default: return 'Watching quietly.';
  }
}

const EMOTION: Partial<Record<NonNullable<PetView['behavior']>, SpiritEmotion>> = {
  deep_focus: 'FOCUSED', recovering: 'HAPPY', second_screen_overlap: 'HAPPY', distracted: 'DISTRACTED', fatigued: 'SLEEPY', drifting: 'SLEEPY',
};

type Session = NonNullable<UiSnapshot['inputs']['declaredSession']>;

function useTimeLeft(session: Session | null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!session) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [session?.startedTs]);
  if (!session) return null;
  const totalMs = session.plannedMin * 60000;
  const left = Math.min(totalMs, Math.max(0, session.startedTs + totalMs - now));
  return {
    clock: `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`,
    percent: 100 - (left / totalMs) * 100,
  };
}

/** The display: status at a glance, and the countdown while a session runs. */
function Display({ data, unavailable, bubble, session, onEnd }: {
  data: UiSnapshot | null; unavailable: boolean; bubble: string | null; session: Session | null; onEnd: () => void;
}) {
  const time = useTimeLeft(session);
  return (
    <section className={session ? 'display running' : 'display'}>
      <div className="led-screen">
        <MatrixScreen emotion={(data?.pet.behavior && EMOTION[data.pet.behavior]) || 'CURIOUS'} session={session} width={341} />
      </div>
      {time && session ? (
        <>
          <p className="sr-only" role="timer">{time.clock}</p>
          <span className="sr-only" role="progressbar" aria-label="Session progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(time.percent)} />
          <h1>{session.task === 'unknown' ? 'Focus session' : `${taskLabel(session.task)} session`}</h1>
          <p aria-live="polite">{bubble ?? petStatus(data?.pet, unavailable)}</p>
          <button className="button on-sky" onClick={onEnd}>End session</button>
        </>
      ) : (
        <>
          <h1>Ready</h1>
          <p aria-live="polite">{bubble ?? petStatus(data?.pet, unavailable)}</p>
        </>
      )}
    </section>
  );
}

function WeekChart({ week }: { week: WeekSummary | null }) {
  const max = Math.max(60, ...(week?.days ?? []).map((d) => d.deepWorkMinutes));
  const empty = !week || week.totalDeepWorkMinutes === 0;
  return (
    <section className="card">
      <div className="card-head">
        <h2>Focus this week</h2>
        {!empty && <strong>{formatMinutes(week.totalDeepWorkMinutes)}</strong>}
      </div>
      {empty ? (
        <p className="muted">No focus recorded yet. Each day fills in as you work.</p>
      ) : (
        <ol className="bars">
          {week.days.map((day, i) => (
            <li key={day.date} className={i === week.days.length - 1 ? 'today' : ''} aria-label={`${day.date}: ${formatMinutes(day.deepWorkMinutes)}`}>
              <span className="bar-value" aria-hidden="true">{day.deepWorkMinutes || ''}</span>
              <span className="bar" style={{ height: `${Math.round((day.deepWorkMinutes / max) * 100)}px` }} aria-hidden="true" />
              <span className="bar-label" aria-hidden="true">{day.day}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function FocusTab({ data, unavailable, bubble, summary, goalMin, finished, onFinishedSeen }: {
  data: UiSnapshot | null; unavailable: boolean; bubble: string | null; summary: HumanSummary | null; goalMin: number; finished: SessionRecord | null; onFinishedSeen: () => void;
}) {
  const [task, setTask] = useState<string>(PRESETS[0].task);
  const [minutes, setMinutes] = useState<number>(PRESETS[0].minutes);
  const [notice, setNotice] = useState('');
  // The choice shows at once; the snapshot catches up on the next poll.
  const [picked, setPicked] = useState<ModeId | null>(null);
  const selected = picked ?? data?.mode?.selected ?? 'standard';
  const mode = { selected, active: resolveMode(selected, new Date().getHours(), data?.inputs.declaredSession?.task ?? task) };
  const modeMinutes = MODES[mode.active].minutes;
  useEffect(() => { setMinutes(modeMinutes ?? PRESETS.find((p) => p.task === task)!.minutes); }, [modeMinutes, task]);
  const selectMode = (id: ModeId) => { setPicked(id); void window.dhyan.petAction(`mode:${id}`); };
  useEffect(() => { if (picked && data?.mode?.selected === picked) setPicked(null); }, [data?.mode?.selected, picked]);
  const { data: week } = useEngine<WeekSummary>('/v1/insights/weekly-wrapped', 30_000);

  const phoneOn = data?.pairing.status === 'paired' && data.sync?.status === 'connected';
  const remote = data?.inputs.remote;
  const remoteFresh = Boolean(remote?.connected && Date.now() - remote.ts < 30000);
  const session = data?.inputs.declaredSession ?? null;

  // "Session started" is old news once that session is over.
  useEffect(() => { if (!session) setNotice((old) => (old.includes('started') && !old.startsWith('Break') ? '' : old)); }, [session?.startedTs]);

  const start = async () => {
    const result = await window.dhyan.declareSession({ task, plannedMin: minutes, strict: true });
    if (result.ok && phoneOn) {
      const sent = await window.dhyan.syncCommand('declare_session', { task, plannedMin: minutes, strict: true }).catch(() => false);
      setNotice(sent ? 'Started on your laptop and phone.' : 'Started on your laptop. Your phone did not answer.');
    } else setNotice(result.message);
  };
  const end = async () => {
    await window.dhyan.endSession();
    if (phoneOn) await window.dhyan.syncCommand('end_session', {}).catch(() => false);
    setNotice('Session ended.');
  };
  const showNow = async (args: Record<string, unknown>) => {
    const sent = await window.dhyan.syncCommand('show_now', args).catch(() => false);
    setNotice(sent ? 'Asked your phone to show it.' : 'Your phone did not answer.');
  };

  const today = week?.days.at(-1)?.deepWorkMinutes ?? data?.focus.minutes ?? null;
  const suggestion = summary?.todayImpact;

  return (
    <div className="columns">
      <div className="stack">
        <Display data={data} unavailable={unavailable} bubble={bubble} session={session} onEnd={() => void end()} />

        {session && !MODES[mode.active].quiet && <Nudge sessionMinutes={Math.max(0, Math.floor((Date.now() - session.startedTs) / 60000))} />}

        {finished && !session && (
          <SessionDone record={finished} onClose={onFinishedSeen} onBreak={() => { void window.dhyan.petAction('break15'); setNotice('Break started. Hunch will not nudge you for 15 minutes.'); onFinishedSeen(); }} />
        )}
        {!session && (
          <section className="card">
            <h2>Start a focus session</h2>
            <div className="presets" role="radiogroup" aria-label="What are you working on?">
              {PRESETS.map((preset) => (
                <button
                  key={preset.task}
                  role="radio"
                  aria-checked={task === preset.task}
                  className="preset"
                  onClick={() => { setTask(preset.task); setMinutes(modeMinutes ?? preset.minutes); }}
                >
                  <span>{preset.label}</span>
                  <small>{modeMinutes ?? preset.minutes} min</small>
                </button>
              ))}
            </div>
            <Dial minutes={minutes} onChange={setMinutes} />
            {suggestion && summary?.calibrationStatus?.isCalibrated && suggestion.recommendedSessionMinutes !== minutes && (
              <p className="muted center">
                Suggested today: {suggestion.recommendedSessionMinutes} min. {suggestion.sessionReason}.{' '}
                <button className="link" onClick={() => setMinutes(suggestion.recommendedSessionMinutes)}>Use it</button>
              </p>
            )}
            <button className="button primary wide" onClick={() => void start()}>
              {phoneOn ? 'Start on laptop and phone' : 'Start session'}
            </button>
          </section>
        )}
        <p className="notice" role="status">{notice}</p>
      </div>

      <aside className="stack">
        <ModeCard mode={mode} onSelect={selectMode} />
        <GoalCard todayMin={today} goalMin={goalMin} week={week} />
        <WeekChart week={week} />
        <FocusSound />
        {remoteFresh && remote && (
          <section className="card">
            <div className="card-head">
              <h2>Held on your phone</h2>
              {remote.heldItems.length > 0 && <button className="button small" onClick={() => void showNow({ all: true })}>Show all</button>}
            </div>
            {remote.heldItems.length === 0 ? <p className="muted">Nothing is being held.</p> : (
              <ul className="rows">
                {remote.heldItems.map((item) => (
                  <li key={item.heldId}>
                    <span>{item.appCat.replace(/_/g, ' ')}</span>
                    <button className="button small" onClick={() => void showNow({ heldId: item.heldId })}>Show now</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </aside>
    </div>
  );
}
