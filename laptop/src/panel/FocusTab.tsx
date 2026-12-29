import React, { useEffect, useRef, useState } from 'react';
import { Nudge } from './Nudge';
import { CloudSpiritCanvas, type SpiritEmotion } from '../pet/CloudSpiritCanvas';
import type { UiSnapshot } from '../shared/ui';
import type { PetView } from '../pet/petStateMachine';
import { FocusSound } from './FocusSound';
import { PRESETS, taskLabel } from './presets';
import { GoalCard, SessionDone } from './sessions';
import type { SessionRecord } from '../shared/sessions';
import { formatMinutes, useEngine, type HumanSummary, type WeekSummary } from './engine';

const MIN = 5;
const MAX = 180;
const clamp = (value: number) => Math.max(MIN, Math.min(MAX, Math.round(value / 5) * 5));

function Dial({ minutes, onChange }: { minutes: number; onChange: (value: number) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const fromPointer = (event: React.PointerEvent) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return;
    const x = ((event.clientX - box.left) / box.width) * 280 - 140;
    const y = ((event.clientY - box.top) / box.height) * 128 - 115;
    const fraction = Math.max(0, Math.min(1, 1 - Math.atan2(Math.max(0, -y), x) / Math.PI));
    onChange(clamp(fraction * MAX));
  };
  const ticks = Array.from({ length: 37 }, (_, i) => {
    const angle = Math.PI + (i / 36) * Math.PI;
    const inner = i % 6 === 0 ? 82 : 87;
    return (
      <line
        key={i}
        x1={140 + inner * Math.cos(angle)}
        y1={115 + inner * Math.sin(angle)}
        x2={140 + 97 * Math.cos(angle)}
        y2={115 + 97 * Math.sin(angle)}
        className={i * 5 <= minutes ? 'dial-tick on' : 'dial-tick'}
      />
    );
  });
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
      <svg ref={svg} viewBox="0 0 280 128" aria-hidden="true">{ticks}</svg>
      <div className="dial-readout">{minutes}<span>minutes</span></div>
    </div>
  );
}

/** Only the VS Code window in front stays connected, so one in the background is normal. */
const seenLately = (ts: number | null | undefined) => (ts && Date.now() - ts < 30 * 60_000 ? 'In the background' : 'Not connected');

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

/** Pip's sky: the status at a glance, and the countdown while a session runs. */
function Sky({ data, unavailable, bubble, session, onEnd }: {
  data: UiSnapshot | null; unavailable: boolean; bubble: string | null; session: Session | null; onEnd: () => void;
}) {
  const time = useTimeLeft(session);
  return (
    <section className={session ? 'sky-stage running' : 'sky-stage'}>
      <div className="orbit">
        {time && (
          <svg viewBox="0 0 200 200" role="progressbar" aria-label="Session progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(time.percent)}>
            <circle cx="100" cy="100" r="94" pathLength="100" />
            <circle className="fill" cx="100" cy="100" r="94" pathLength="100" strokeDasharray={`${Math.max(0.5, time.percent)} 100`} />
          </svg>
        )}
        <CloudSpiritCanvas emotion={(data?.pet.behavior && EMOTION[data.pet.behavior]) || 'CURIOUS'} width={180} height={128} interactive />
      </div>
      {time && session ? (
        <>
          <p className="session-clock" role="timer">{time.clock}</p>
          <h1>{session.task === 'unknown' ? 'Focus session' : `${taskLabel(session.task)} session`}</h1>
          <p aria-live="polite">{bubble ?? petStatus(data?.pet, unavailable)}</p>
          <button className="button on-sky" onClick={onEnd}>End session</button>
        </>
      ) : (
        <>
          <h1>Pip</h1>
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

export function FocusTab({ data, unavailable, bubble, summary, onConnect, goalMin, finished, onFinishedSeen }: {
  data: UiSnapshot | null; unavailable: boolean; bubble: string | null; summary: HumanSummary | null; onConnect: () => void;
  goalMin: number; finished: SessionRecord | null; onFinishedSeen: () => void;
}) {
  const [task, setTask] = useState<string>(PRESETS[0].task);
  const [minutes, setMinutes] = useState<number>(PRESETS[0].minutes);
  const [notice, setNotice] = useState('');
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
  const links = [
    { name: 'Learning engine', on: data?.engine === 'ready', off: data?.engine === 'port_in_use' ? 'Port 8765 is in use by another app' : data?.engine === 'starting' ? 'Starting' : 'Not running' },
    { name: 'Phone', on: phoneOn, off: data?.pairing.status === 'paired' ? 'Paired, not connected' : 'Not paired' },
    { name: 'VS Code', on: Boolean(data?.ingest?.vscode.online), off: seenLately(data?.ingest?.vscode.lastSeenTs) },
    { name: 'Browser', on: Boolean(data?.ingest?.browser.online), off: seenLately(data?.ingest?.browser.lastSeenTs) },
  ];

  return (
    <div className="columns">
      <div className="stack">
        <Sky data={data} unavailable={unavailable} bubble={bubble} session={session} onEnd={() => void end()} />

        {session && <Nudge sessionMinutes={Math.max(0, Math.floor((Date.now() - session.startedTs) / 60000))} />}

        {finished && !session && (
          <SessionDone record={finished} onClose={onFinishedSeen} onBreak={() => { void window.dhyan.petAction('break15'); setNotice('Break started. Pip will not nudge you for 15 minutes.'); onFinishedSeen(); }} />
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
                  className={`preset ${preset.tone}`}
                  onClick={() => { setTask(preset.task); setMinutes(preset.minutes); }}
                >
                  <span>{preset.label}</span>
                  <small>{preset.minutes} min</small>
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
        <section className="card">
          <div className="card-head">
            <h2>Connections</h2>
            <button className="button small" onClick={onConnect}>Set up</button>
          </div>
          <ul className="rows">
            {links.map((link) => (
              <li key={link.name}>
                <span>{link.name}</span>
                <span className={link.on ? 'state on' : 'state'}>{link.on ? 'Connected' : link.off}</span>
              </li>
            ))}
          </ul>
        </section>
      </aside>
    </div>
  );
}
