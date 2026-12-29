import React from 'react';
import type { UiSnapshot } from '../shared/ui';
import { IS_MAC, modKey } from '../shared/platform';

/** Only the VS Code window in front stays connected, so one in the background is normal. */
const seenLately = (ts: number | null | undefined) => (ts && Date.now() - ts < 30 * 60_000 ? 'In the background' : 'Not connected');

export function links(data: UiSnapshot | null) {
  const phoneOn = data?.pairing.status === 'paired' && data.sync?.status === 'connected';
  return [
    { key: 'engine', name: 'Learning engine', on: data?.engine === 'ready', off: data?.engine === 'port_in_use' ? 'Port 8765 is in use by another app' : data?.engine === 'starting' ? 'Starting' : 'Not running' },
    { key: 'phone', name: 'Phone', on: phoneOn, off: data?.pairing.status === 'paired' ? 'Paired, not connected' : 'Not paired' },
    { key: 'vs code', name: 'VS Code', on: Boolean(data?.ingest?.vscode.online), off: seenLately(data?.ingest?.vscode.lastSeenTs) },
    { key: 'browser', name: 'Browser', on: Boolean(data?.ingest?.browser.online), off: seenLately(data?.ingest?.browser.lastSeenTs) },
  ];
}

/** One line across the top: what is connected, and the way to any command. */
export function StatusBar({ data, onConnect, onSearch, mark }: { data: UiSnapshot | null; onConnect: () => void; onSearch: () => void; mark: string }) {
  return (
    <header className="topbar">
      <span className="wordmark"><img src={mark} alt="" />hunch</span>
      <ul className="links" aria-label="Connections">
        {links(data).map((link) => {
          const state = link.on ? 'Connected' : link.off;
          return (
            <li key={link.key}>
              <button className={link.on ? 'link-chip on' : 'link-chip'} onClick={onConnect} title={`${link.name}: ${state}`} aria-label={`${link.name}: ${state}`}>
                <i aria-hidden="true" />{link.key}
              </button>
            </li>
          );
        })}
      </ul>
      <button className="search" onClick={onSearch} aria-keyshortcuts={IS_MAC ? 'Meta+K' : 'Control+K'}><span aria-hidden="true">&gt;</span> Run a command <kbd>{modKey('K')}</kbd></button>
    </header>
  );
}
