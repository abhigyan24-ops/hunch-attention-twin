import React, { useEffect, useState } from 'react';
import type { DhyanUi, UiSnapshot } from '../shared/ui';

type Config = Awaited<ReturnType<DhyanUi['ingestConfiguration']>>;

export function ConnectTab({ data }: { data: UiSnapshot | null }) {
  const [relay, setRelay] = useState('');
  const [pairNotice, setPairNotice] = useState('');
  const [confirmUnpair, setConfirmUnpair] = useState(false);
  const [config, setConfig] = useState<Config | null>(null);
  const [ids, setIds] = useState('');
  const [tokenVisible, setTokenVisible] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    void window.dhyan.ingestConfiguration().then((value) => {
      if (!active) return;
      setConfig(value);
      setIds(value.allowedExtensionIds.join('\n'));
    }).catch(() => { if (active) setNotice('Extension settings could not be loaded.'); });
    return () => { active = false; };
  }, []);

  const pairing = data?.pairing;
  const paired = pairing?.status === 'paired';
  const saveIds = async () => {
    const list = ids.split(/[\s,]+/).filter(Boolean);
    if (!list.every((id) => /^[a-p]{32}$/.test(id))) {
      setNotice('An extension ID is 32 letters from a to p. Copy it from the Hunch extension’s settings page.');
      return;
    }
    setNotice(await window.dhyan.saveExtensionIds(list) ? 'Saved. The browser will connect in a few seconds.' : 'Could not save the extension ID.');
  };

  return (
    <div className="stack narrow">
      <section className="card">
        <h1>Phone</h1>
        <p className="muted">{pairing?.label ?? 'Not paired'}{paired && data?.sync ? `. ${data.sync.label}.` : ''}</p>
        {!paired && pairing?.status !== 'pending' && (
          <form
            className="field-row"
            onSubmit={(e) => {
              e.preventDefault();
              void window.dhyan.beginPairing(relay.trim()).then((ok) => setPairNotice(ok ? '' : 'Pairing could not start. Check the relay address.'));
            }}
          >
            <label htmlFor="relay">Relay address</label>
            <input id="relay" className="input" value={relay} onChange={(e) => setRelay(e.target.value)} placeholder="wss://your-relay.example/ws" spellCheck={false} />
            <button className="button primary" type="submit" disabled={!relay.trim()}>Pair a phone</button>
          </form>
        )}
        {pairing?.code && <p>Type this code on your phone: <strong className="code">{pairing.code}</strong></p>}
        {pairing?.sas && <p>Check that your phone shows the same digits: <strong className="code">{pairing.sas}</strong></p>}
        {pairing?.confirmationNeeded && (
          <div className="actions">
            <button className="button primary" onClick={() => void window.dhyan.confirmPairing(true, pairing.confirmationId ?? '')}>They match</button>
            <button className="button" onClick={() => void window.dhyan.confirmPairing(false, pairing.confirmationId ?? '')}>They are different</button>
          </div>
        )}
        {paired && !confirmUnpair && (
          <div className="actions">
            <button
              className="button"
              onClick={() => void window.dhyan.syncCommand('kill_switch', { on: true }).catch(() => false)
                .then((ok) => setPairNotice(ok ? 'Asked your phone to stop holding notifications.' : 'Your phone did not answer.'))}
            >
              Stop holding notifications
            </button>
            <button className="button" onClick={() => setConfirmUnpair(true)}>Unpair phone</button>
          </div>
        )}
        {paired && confirmUnpair && (
          <div className="actions">
            <span>Unpair this phone? You can pair it again later.</span>
            <button
              className="button danger"
              onClick={() => void window.dhyan.unpair().then((ok) => { setConfirmUnpair(false); setPairNotice(ok ? 'Phone unpaired.' : 'Could not unpair.'); })}
            >
              Unpair
            </button>
            <button className="button" onClick={() => setConfirmUnpair(false)}>Keep paired</button>
          </div>
        )}
        <p className="notice" role="status">{pairNotice}</p>
      </section>

      <section className="card">
        <h1>VS Code</h1>
        <p className="muted">
          {data?.ingest?.vscode.online ? 'Connected.' : 'Install the Hunch extension. It finds this app by itself, with nothing to copy.'}
        </p>
      </section>

      <section className="card">
        <h1>Browser</h1>
        <p className="muted">
          {data?.ingest?.browser.online ? 'Connected.' : 'Open the Hunch extension’s settings page, then swap these two values.'}
        </p>
        <div className="field-row">
          <label htmlFor="token">Token to paste into the extension</label>
          <input id="token" className="input" readOnly type={tokenVisible ? 'text' : 'password'} value={config?.token ?? ''} />
          <button className="button" onClick={() => setTokenVisible(!tokenVisible)}>{tokenVisible ? 'Hide' : 'Show'}</button>
          <button className="button" disabled={!config?.token} onClick={() => void window.dhyan.copyIngestToken().then((ok) => setNotice(ok ? 'Token copied.' : 'Could not copy the token.'))}>Copy</button>
        </div>
        <div className="field-row">
          <label htmlFor="ids">Extension ID shown on that page</label>
          <textarea id="ids" className="input" rows={2} value={ids} onChange={(e) => setIds(e.target.value)} spellCheck={false} />
          <button className="button primary" onClick={() => void saveIds()}>Save</button>
        </div>
        <p className="notice" role="status">{notice || (config && !config.available ? config.message : '')}</p>
      </section>
    </div>
  );
}
