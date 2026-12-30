import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PipCompanion } from '../pet/PipCompanion';
import { nextBubble, type BubbleState } from '../pet/bubbles';
import { ConnectTab } from './ConnectTab';
import { FocusTab } from './FocusTab';
import { InsightsTab } from './InsightsTab';
import { CommandPalette, type Command } from './CommandPalette';
import { SOUNDS, useSoundContext } from './FocusSound';
import { flowAudioEngine } from './audio/flowAudioEngine';
import { usePrefs } from './prefs';
import { PRESETS } from './presets';
import { MODES, MODE_IDS } from '../shared/modes';
import { useSessionHistory } from './sessions';
import { SettingsTab } from './SettingsTab';
import { Welcome } from './Welcome';
import { useEngine, type Circadian, type HumanSummary } from './engine';
import type { DhyanUi, UiSnapshot } from '../shared/ui';
import '@fontsource/doto/latin-700.css';
import '@fontsource/doto/latin-900.css';
import '@fontsource/geist-mono/latin-400.css';
import '@fontsource/geist-mono/latin-500.css';
import '@fontsource/geist-mono/latin-600.css';
import '@fontsource/geist-mono/latin-700.css';
import './style.css';
import { StatusBar } from './StatusBar';
import mark from '../../../brand/hunch-mark.svg?no-inline';
import { IS_MAC, modKey } from '../shared/platform';

declare global {
  interface Window {
    dhyan: DhyanUi;
  }
}

function useSnapshot() {
  const [data, setData] = useState<UiSnapshot | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [bubble, setBubble] = useState<string | null>(null);
  const cooldown = useRef<BubbleState>({ lastShown: {} });
  useEffect(() => {
    let active = true;
    const poll = () => void window.dhyan.snapshot().then((value) => {
      if (!active) return;
      setData(value);
      setUnavailable(false);
      const result = nextBubble(value.pet.behavior, cooldown.current, Date.now());
      cooldown.current = result.state;
      setBubble(result.bubble);
    }).catch(() => {
      if (active) setUnavailable(true);
    });
    poll();
    const timer = setInterval(poll, 2000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  return { data, unavailable, bubble };
}

/** Colours follow the active mode (see style.css). */
function useModeColours(active: string | undefined) {
  useEffect(() => { document.documentElement.dataset.mode = active ?? 'standard'; }, [active]);
}

/** The small always-on-top window with Pip. */
function PetWindow() {
  const { data, unavailable, bubble } = useSnapshot();
  useModeColours(data?.mode?.active);
  const hitbox = useRef<HTMLDivElement>(null);
  const [nearTop, setNearTop] = useState(false);
  useEffect(() => {
    const element = hitbox.current;
    if (!element) return;
    let start: { x: number; y: number } | null = null;
    let dragged = false;
    const down = (event: PointerEvent) => {
      if (event.button !== 0 || (event.target as Element).closest('.pip-actions')) return;
      start = { x: event.screenX, y: event.screenY };
      dragged = false;
      (event.target as Element).setPointerCapture(event.pointerId);
      window.dhyan.dragPetActive(true);
    };
    const move = (event: PointerEvent) => { if (start && Math.hypot(event.screenX - start.x, event.screenY - start.y) > 4) dragged = true; };
    const up = () => { if (!start) return; start = null; window.dhyan.dragPetActive(false); };
    // A drag ends on the button under the pointer, which must not count as a click that opens Hunch.
    const click = (event: MouseEvent) => { if (!dragged) return; dragged = false; event.stopPropagation(); event.preventDefault(); };
    const enter = () => window.dhyan.setIgnoreMouseEvents(false);
    const leave = () => window.dhyan.setIgnoreMouseEvents(true);
    const over = (event: PointerEvent) => ((event.target as Element).closest('.pet-note') ? enter() : leave());
    element.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    element.addEventListener('click', click, true);
    element.addEventListener('pointerover', over);
    element.addEventListener('mouseleave', leave);
    // Near the top of a screen the room above Pip is off it, so the bubble moves underneath.
    const timer = setInterval(() => setNearTop(window.screenY < ((window.screen as Screen & { availTop?: number }).availTop ?? 0)), 300);
    return () => {
      clearInterval(timer);
      element.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      element.removeEventListener('click', click, true);
      element.removeEventListener('pointerover', over);
      element.removeEventListener('mouseleave', leave);
    };
  }, []);

  return (
      <div id="pip-hitbox" ref={hitbox} className={nearTop ? 'note-below' : undefined}>
        <PipCompanion
          behavior={unavailable ? null : data?.pet.behavior ?? null}
          speechBubble={unavailable ? 'I lost touch with Hunch' : data?.reaction?.message ?? bubble}
          heldCount={unavailable ? null : data?.pet.heldCount ?? null}
          reactionLevel={data?.reaction?.level ?? 0}
          celebrating={data?.reaction?.celebrate === true}
          session={data?.inputs.declaredSession ?? null}
          onClick={() => window.dhyan.openPanel()}
        >
        {data?.reaction?.level === 2 && data.reaction.message && <div className="pip-actions"><button onClick={() => void window.dhyan.petAction('back')}>Back to task</button><button aria-label="Dismiss nudge" onClick={() => void window.dhyan.petAction('dismiss')}>✕</button></div>}
        {data?.reaction?.level === 4 && data.reaction.message && <div className="pip-actions"><button onClick={() => void window.dhyan.petAction('back')}>Back to task</button><button onClick={() => void window.dhyan.petAction('break15')}>Break 15 min</button><button onClick={() => void window.dhyan.petAction('dismiss')}>Not distracted</button><button onClick={() => void window.dhyan.petAction('focus25')}>Focus 25 min</button></div>}
        {data?.reaction?.level === 3 && data.reaction.message && <div className="pip-actions"><button onClick={() => void window.dhyan.petAction('back')}>Refocus now</button><button onClick={() => void window.dhyan.petAction('break15')}>Break 15 min</button><button onClick={() => void window.dhyan.petAction('dismiss')}>Not distracted</button></div>}
        </PipCompanion>
        {data?.demo && <small style={{ display: 'block', textAlign: 'center', fontSize: '9px' }}>DEV SIMULATION</small>}
      </div>
  );
}

const TABS = [['focus', 'Focus'], ['insights', 'Insights'], ['connect', 'Connect'], ['settings', 'Settings']] as const;
type TabKey = (typeof TABS)[number][0];

function Panel() {
  const { data, unavailable, bubble } = useSnapshot();
  const [tab, setTab] = useState<TabKey>('focus');
  useModeColours(data?.mode?.active);
  const { data: summary } = useEngine<HumanSummary>('/v1/insights/human-summary', 60_000);
  const { data: circadian } = useEngine<Circadian>('/v1/wellbeing/circadian', 60_000);
  const warning = summary?.distractionForecast?.preDistractionShieldTrigger ? 'You usually lose focus around now. Stay with it.' : null;
  const windDown = Boolean(circadian?.windDownActive);
  const [prefs, update] = usePrefs();
  const { history, refresh } = useSessionHistory();
  const [palette, setPalette] = useState(false);
  const closePalette = useCallback(() => setPalette(false), []);
  useSoundContext();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(IS_MAC ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey) || event.altKey || document.querySelector('dialog.welcome')) return;
      if (event.key.toLowerCase() === 'k') { event.preventDefault(); setPalette((open) => !open); return; }
      const next = TABS[Number(event.key) - 1];
      if (next) { event.preventDefault(); setPalette(false); setTab(next[0]); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const last = history?.sessions[0];
  const finished = last?.completed && last.startedTs > prefs.seenSession && Date.now() - last.endedTs < 60 * 60_000 ? last : null;

  const session = data?.inputs.declaredSession ?? null;
  const phoneOn = data?.pairing.status === 'paired' && data.sync?.status === 'connected';
  const start = async (task: string, plannedMin: number) => {
    const args = { task, plannedMin, strict: true };
    const result = await window.dhyan.declareSession(args);
    if (result.ok && phoneOn) await window.dhyan.syncCommand('declare_session', args).catch(() => false);
    setTab('focus');
  };
  const end = async () => {
    await window.dhyan.endSession();
    if (phoneOn) await window.dhyan.syncCommand('end_session', {}).catch(() => false);
  };
  const commands: Command[] = [
    ...(session
      ? [{ id: 'end', label: 'End the focus session', run: () => void end() }]
      : PRESETS.map((p) => ({ id: p.task, label: `Start ${p.minutes} minutes of ${p.task === 'unknown' ? 'focus' : p.label.toLowerCase()}`, run: () => void start(p.task, p.minutes) }))),
    ...TABS.map(([key, label], i) => ({ id: `tab-${key}`, label: `Open ${label}`, hint: modKey(i + 1), run: () => setTab(key) })),
    ...SOUNDS.map(([mode, label]) => ({ id: `sound-${mode}`, label: mode === 'off' ? 'Turn focus sound off' : `Play ${label.toLowerCase()}`, run: () => flowAudioEngine.setMode(mode) })),
    ...MODE_IDS.map((id) => ({ id: `mode-${id}`, label: `Switch to ${MODES[id].label} mode`, run: () => void window.dhyan.petAction(`mode:${id}`) })),
    { id: 'light', label: 'Use the light theme', run: () => update({ theme: 'light' }) },
    { id: 'dark', label: 'Use the dark theme', run: () => update({ theme: 'dark' }) },
  ];

  return (
    <div className={windDown ? 'app wind-down' : 'app'}>
      <StatusBar data={data} mark={mark} onConnect={() => setTab('connect')} onSearch={() => setPalette(true)} />
      <nav className="rail" aria-label="Main">
        {TABS.map(([key, label], i) => (
          <button key={key} aria-current={tab === key ? 'page' : undefined} aria-keyshortcuts={`${IS_MAC ? 'Meta' : 'Control'}+${i + 1}`} onClick={() => setTab(key)}>
            <span className="key" aria-hidden="true">{i + 1}</span>
            {label}
          </button>
        ))}
      </nav>
      <main>
        {windDown && <p className="banner">Bedtime is close. This is a good moment to wrap up.</p>}
        {data?.diagnostics.paused && <p className="banner danger">Hunch cannot save your activity right now. Check that your disk has free space, then restart Hunch.</p>}
        {tab === 'focus' && <FocusTab data={data} unavailable={unavailable} bubble={warning ?? bubble} summary={summary} goalMin={prefs.goalMin} finished={finished} onFinishedSeen={() => update({ seenSession: finished?.startedTs ?? prefs.seenSession })} />}
        {tab === 'insights' && <InsightsTab engine={data?.engine} history={history} />}
        {tab === 'connect' && <ConnectTab data={data} />}
        {tab === 'settings' && <SettingsTab prefs={prefs} update={update} history={history} refresh={refresh} />}
      </main>
      {palette && <CommandPalette commands={commands} onClose={closePalette} />}
      {!prefs.welcomed && <Welcome goalMin={prefs.goalMin} onGoal={(goalMin) => update({ goalMin })} onDone={(connect) => { update({ welcomed: true }); if (connect) setTab('connect'); }} />}
    </div>
  );
}

const root = document.getElementById('root');
if (root) {
  const panel = new URLSearchParams(location.search).get('view') === 'panel';
  createRoot(root).render(panel ? <Panel /> : <PetWindow />);
}
