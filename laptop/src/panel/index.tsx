import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PipCompanion } from '../pet/PipCompanion';
import { nextBubble, type BubbleState } from '../pet/bubbles';
import { ConnectTab } from './ConnectTab';
import { FocusTab } from './FocusTab';
import { InsightsTab } from './InsightsTab';
import { SimulateTab } from './SimulateTab';
import { useEngine, type Circadian, type HumanSummary } from './engine';
import type { DhyanUi, UiSnapshot } from '../shared/ui';
import './style.css';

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

/** The small always-on-top window with Pip. */
function PetWindow() {
  const { data, unavailable, bubble } = useSnapshot();
  const hitbox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = hitbox.current;
    if (!element) return;
    let dragging = false, lastX = 0, lastY = 0;
    const down = (event: PointerEvent) => { if((event.target as Element).closest('.pip-actions'))return; dragging = true; lastX = event.screenX; lastY = event.screenY; element.setPointerCapture(event.pointerId); window.dhyan.dragPetActive(true); };
    const move = (event: PointerEvent) => { if (!dragging) return; window.dhyan.movePet(event.screenX-lastX,event.screenY-lastY);lastX=event.screenX; lastY=event.screenY; };
    const up = () => { dragging = false; window.dhyan.dragPetActive(false); window.dhyan.setIgnoreMouseEvents(true); };
    element.addEventListener('pointerdown',down);
    element.addEventListener('pointermove',move);
    element.addEventListener('pointerup',up);
    const enter = () => window.dhyan.setIgnoreMouseEvents(false);
    const leave = () => window.dhyan.setIgnoreMouseEvents(true);
    element.addEventListener('mouseenter', enter);
    element.addEventListener('mouseleave', leave);
    return () => {
      element.removeEventListener('mouseenter', enter);
      element.removeEventListener('pointerdown',down);
      element.removeEventListener('pointermove',move);
      element.removeEventListener('pointerup',up);
      element.removeEventListener('mouseleave', leave);
    };
  }, []);

  return (
      <div id="pip-hitbox" ref={hitbox}>
        <PipCompanion
          behavior={unavailable ? null : data?.pet.behavior ?? null}
          speechBubble={unavailable ? 'I lost touch with Hunch' : data?.reaction?.message ?? bubble}
          heldCount={unavailable ? null : data?.pet.heldCount ?? null}
          reactionLevel={data?.reaction?.level ?? 0}
          celebrating={data?.reaction?.celebrate === true}
          gaze={data?.reaction?.gaze}
          onClick={() => window.dhyan.openPanel()}
        />
        {data?.reaction?.level === 2 && data.reaction.message && <div className="pip-actions"><button onClick={() => void window.dhyan.petAction('back')}>Back to task</button><button aria-label="Dismiss nudge" onClick={() => void window.dhyan.petAction('dismiss')}>✕</button></div>}
        {data?.reaction?.level === 4 && data.reaction.message && <div className="pip-actions"><button onClick={() => void window.dhyan.petAction('back')}>Back to task</button><button onClick={() => void window.dhyan.petAction('break15')}>Break 15 min</button><button onClick={() => void window.dhyan.petAction('dismiss')}>Not distracted</button><button onClick={() => void window.dhyan.petAction('focus25')}>Focus 25 min</button></div>}
        {data?.reaction?.level === 3 && data.reaction.message && <div className="pip-actions"><button onClick={() => void window.dhyan.petAction('back')}>Refocus now</button><button onClick={() => void window.dhyan.petAction('break15')}>Break 15 min</button><button onClick={() => void window.dhyan.petAction('dismiss')}>Not distracted</button></div>}
        {data?.demo && <small style={{ display: 'block', textAlign: 'center', fontSize: '9px' }}>DEV SIMULATION</small>}
      </div>
  );
}

const ICONS: Record<string, React.ReactNode> = {
  focus: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="2.5" /></>,
  insights: <path d="M5 19v-6M12 19V5M19 19v-9" />,
  simulate: <><path d="M4 8h9M17 8h3M4 16h3M11 16h9" /><circle cx="15" cy="8" r="2" /><circle cx="9" cy="16" r="2" /></>,
  connect: <path d="M9 15l6-6M10.5 6.5l1.2-1.2a4 4 0 0 1 5.7 5.7l-1.2 1.2M13.5 17.5l-1.2 1.2a4 4 0 0 1-5.7-5.7l1.2-1.2" />,
};
const TABS = [['focus', 'Focus'], ['insights', 'Insights'], ['simulate', 'What-if'], ['connect', 'Connect']] as const;
type TabKey = (typeof TABS)[number][0];

function Panel() {
  const { data, unavailable, bubble } = useSnapshot();
  const [tab, setTab] = useState<TabKey>('focus');
  const { data: summary } = useEngine<HumanSummary>('/v1/insights/human-summary', 60_000);
  const { data: circadian } = useEngine<Circadian>('/v1/wellbeing/circadian', 60_000);
  const warning = summary?.distractionForecast?.preDistractionShieldTrigger ? 'You usually lose focus around now. Stay with it.' : null;
  const windDown = Boolean(circadian?.windDownActive);

  return (
    <div className={windDown ? 'app wind-down' : 'app'}>
      <nav className="rail" aria-label="Main">
        <span className="wordmark">Hunch</span>
        {TABS.map(([key, label]) => (
          <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[key]}</svg>
            {label}
          </button>
        ))}
      </nav>
      <main>
        {windDown && <p className="banner">Bedtime is close. This is a good moment to wrap up.</p>}
        {data?.diagnostics.paused && <p className="banner danger">Hunch cannot save your activity right now. Check that your disk has free space, then restart Hunch.</p>}
        {tab === 'focus' && <FocusTab data={data} unavailable={unavailable} bubble={warning ?? bubble} summary={summary} onConnect={() => setTab('connect')} />}
        {tab === 'insights' && <InsightsTab engine={data?.engine} />}
        {tab === 'simulate' && <SimulateTab />}
        {tab === 'connect' && <ConnectTab data={data} />}
      </main>
    </div>
  );
}

const root = document.getElementById('root');
if (root) {
  const panel = new URLSearchParams(location.search).get('view') === 'panel';
  createRoot(root).render(panel ? <Panel /> : <PetWindow />);
}
