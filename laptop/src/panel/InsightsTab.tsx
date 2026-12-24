import React, { useEffect, useRef, useState } from 'react';
import { flowAudioEngine, type FlowAudioState } from './audio/flowAudioEngine';
import type { EngineStatus } from '../main/sidecar';
import { enginePost, formatMinutes, useEngine, type Circadian, type HumanSummary, type WeekSummary } from './engine';

interface Snapshot { file_path?: string; line_number?: number; workspace_name?: string; enclosing_symbol?: string; git_stat_summary?: string; last_build_summary?: string; user_note?: string }
interface ParkedTab { tab_id: string; url: string; title?: string; paused_badge?: string }
interface DeskItem { id: string; item_type: string; content: string; url?: string; title?: string }
interface Update { updateAvailable?: boolean; latestVersion?: string; downloadUrl?: string; releaseHtmlUrl?: string }

const RELEASES = 'https://github.com/abhigyan24-ops/hunch-attention-twin/releases';
const SOUNDS = [['off', 'Off'], ['brown', 'Brown noise'], ['binaural', 'Binaural tone']] as const;

function FocusSound() {
  const [audio, setAudio] = useState<FlowAudioState>(flowAudioEngine.getState());
  const { data: circadian } = useEngine<Circadian>('/v1/wellbeing/circadian', 60_000);
  const { data: call } = useEngine<{ in_call: boolean }>('/v1/flow/call-state', 10_000);
  const { data: build } = useEngine<{ active: boolean }>('/v1/flow/compile-shield', 5_000);
  const building = useRef(false);
  useEffect(() => flowAudioEngine.subscribe(setAudio), []);
  useEffect(() => { flowAudioEngine.setWindDownActive(Boolean(circadian?.windDownActive)); }, [circadian]);
  useEffect(() => { flowAudioEngine.setCallActive(Boolean(call?.in_call)); }, [call]);
  useEffect(() => {
    if (building.current && build && !build.active) flowAudioEngine.setBuildCompleted();
    building.current = Boolean(build?.active);
  }, [build]);

  const state = audio.mode === 'off' ? 'Made on your laptop. No download or streaming.'
    : audio.isDucked ? (audio.duckReason === 'call' ? 'Quieter while you are on a call.' : 'Quieter because your build finished.')
    : audio.isFadingForBedtime ? 'Fading out for bedtime.'
    : audio.isMuted ? 'Muted.' : 'Playing.';
  return (
    <section className="card">
      <h2>Focus sound</h2>
      <p className="muted">{state}</p>
      <div className="actions">
        <div className="segmented" role="radiogroup" aria-label="Focus sound">
          {SOUNDS.map(([mode, label]) => (
            <button key={mode} role="radio" aria-checked={audio.mode === mode} onClick={() => flowAudioEngine.setMode(mode)}>{label}</button>
          ))}
        </div>
        {audio.mode !== 'off' && (
          <>
            <input type="range" className="slider" aria-label="Volume" min="0" max="1" step="0.05" value={audio.volume} onChange={(e) => flowAudioEngine.setVolume(parseFloat(e.target.value))} />
            <button className="button small" onClick={() => flowAudioEngine.setMuted(!audio.isMuted)}>{audio.isMuted ? 'Unmute' : 'Mute'}</button>
          </>
        )}
      </div>
    </section>
  );
}

export function InsightsTab({ engine }: { engine: EngineStatus | undefined }) {
  const { data: summary } = useEngine<HumanSummary>('/v1/insights/human-summary', 15_000);
  const { data: week } = useEngine<WeekSummary>('/v1/insights/weekly-wrapped', 30_000);
  const { data: snap } = useEngine<{ snapshot: Snapshot | null }>('/v1/insights/context-snapshot', 15_000);
  const { data: tabs, refresh: refreshTabs } = useEngine<{ tabs: ParkedTab[] }>('/v1/flow/parked-tabs?unconsumed_only=true', 15_000);
  const { data: desk, refresh: refreshDesk } = useEngine<{ items: DeskItem[] }>('/v1/flow/shared-desk-items?unconsumed_only=true', 15_000);
  const { data: update } = useEngine<Update>('/v1/system/update-check', 3_600_000);
  const [notice, setNotice] = useState('');

  const calibration = summary?.calibrationStatus;
  const forecast = summary?.distractionForecast;
  const ready = calibration?.isCalibrated === true;
  const snapshot = snap?.snapshot;

  const open = async (url: string) => {
    const opened = await window.dhyan.openExternal(url).catch(() => false);
    if (!opened) setNotice('That link could not be opened.');
    return opened;
  };
  const openTab = async (tab: ParkedTab) => {
    if (await open(tab.url)) { await enginePost('/v1/flow/park-tab/consume', { tab_id: tab.tab_id }); await refreshTabs(); }
  };
  const clearDesk = async (id: string) => { await enginePost('/v1/flow/shared-desk-items/consume', { id }); await refreshDesk(); };
  const focus15 = async () => {
    const result = await window.dhyan.declareSession({ task: 'unknown', plannedMin: 15, strict: false });
    setNotice(result.ok ? 'A 15-minute focus session is running.' : result.message);
  };

  if (!summary) {
    return (
      <section className="card narrow">
        <h1>Insights</h1>
        <p className="muted">
          {engine === 'port_in_use' ? 'Another app is using port 8765, so the learning engine cannot start. Close that app, then restart Hunch.'
            : engine === 'offline' ? 'The learning engine is not running. Your activity is still being saved, and insights return when it starts.'
            : 'Loading your insights.'}
        </p>
      </section>
    );
  }

  return (
    <div className="stack narrow">
      {update?.updateAvailable && (
        <div className="banner">
          <span>Hunch {update.latestVersion} is available.</span>
          <button className="button small" onClick={() => void open(update.releaseHtmlUrl || update.downloadUrl || RELEASES)}>See what is new</button>
        </div>
      )}

      <section className="card hero">
        <h1>{ready ? forecast?.humanHeadline : 'Hunch is learning how you focus'}</h1>
        {ready ? (
          <p className="muted">Focus most often ends with: {forecast?.primaryTrigger.toLowerCase()}.</p>
        ) : (
          <>
            <div className="meter" role="progressbar" aria-label="Activity recorded" aria-valuemin={0} aria-valuemax={calibration?.minMinutesRequired ?? 30} aria-valuenow={calibration?.realMinutesTracked ?? 0}>
              <span style={{ width: `${Math.min(100, ((calibration?.realMinutesTracked ?? 0) / (calibration?.minMinutesRequired ?? 30)) * 100)}%` }} />
            </div>
            <p className="muted">{calibration?.realMinutesTracked ?? 0} of {calibration?.minMinutesRequired ?? 30} minutes recorded. Forecasts start after that.</p>
          </>
        )}
        <button className="button primary" onClick={() => void focus15()}>Focus for 15 minutes</button>
        {summary.studyModeActive
          ? <p className="muted">Study mode is on for {summary.remainingStudyMinutes} more min. Lectures and docs count as work.</p>
          : summary.isCodingActiveRecently && <p className="muted">You were just coding, so tutorials count as work.</p>}
      </section>
      <p className="notice" role="status">{notice}</p>

      <div className="tiles four">
        <div className="tile"><span>Focused today</span><strong>{formatMinutes(summary.todayImpact?.deepWorkMinutes ?? 0)}</strong></div>
        <div className="tile"><span>Notifications held today</span><strong>{summary.todayImpact?.interruptionsBlocked ?? 0}</strong></div>
        <div className="tile"><span>Best time to focus</span><strong className="text">{ready ? summary.peakFocusWindow?.windowLabel : 'Still learning'}</strong></div>
        <div className="tile"><span>Riskiest hour</span><strong className="text">{ready ? forecast?.nextHighRiskWindow : 'Still learning'}</strong></div>
      </div>

      {week && week.totalDeepWorkMinutes > 0 && (
        <section className="card">
          <h2>Past 7 days</h2>
          <dl className="facts">
            <div><dt>Focus</dt><dd>{formatMinutes(week.totalDeepWorkMinutes)}</dd></div>
            <div><dt>Longest streak</dt><dd>{formatMinutes(week.longestStreakMinutes)}</dd></div>
            <div><dt>Builds shielded</dt><dd>{week.compileShieldSaves}</dd></div>
            <div><dt>Tabs parked</dt><dd>{week.tabsParkedCount}</dd></div>
          </dl>
        </section>
      )}

      {snapshot?.file_path && (
        <section className="card">
          <h2>Where you left off</h2>
          <p>
            <strong>{snapshot.file_path.split(/[\\/]/).pop()}</strong>
            {snapshot.line_number ? `, line ${snapshot.line_number}` : ''}
            {snapshot.workspace_name ? ` in ${snapshot.workspace_name}` : ''}
          </p>
          <p className="muted">{[snapshot.enclosing_symbol, snapshot.git_stat_summary, snapshot.last_build_summary].filter(Boolean).join(' · ')}</p>
          {snapshot.user_note && <p>{snapshot.user_note}</p>}
        </section>
      )}

      {Boolean(tabs?.tabs.length || desk?.items.length) && (
        <section className="card">
          <h2>Saved for your break</h2>
          <ul className="rows">
            {tabs?.tabs.map((tab) => (
              <li key={tab.tab_id}>
                <span className="grow">{tab.title || tab.url}{tab.paused_badge && <small>{tab.paused_badge}</small>}</span>
                <button className="button small" onClick={() => void openTab(tab)}>Open</button>
              </li>
            ))}
            {desk?.items.map((item) => (
              <li key={item.id}>
                <span className="grow">{item.title || item.content}<small>Sent from your phone</small></span>
                {item.url
                  ? <button className="button small" onClick={() => void open(item.url as string).then((ok) => { if (ok) void clearDesk(item.id); })}>Open</button>
                  : <button className="button small" onClick={() => void navigator.clipboard.writeText(item.content).then(() => setNotice('Copied.'), () => setNotice('Could not copy.'))}>Copy</button>}
                <button className="button small" onClick={() => void clearDesk(item.id)}>Dismiss</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <FocusSound />
    </div>
  );
}
