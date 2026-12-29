import { classifyBrowserTab, classifyUrl } from './domain-classifier.js';

const DEFAULT_PORT = 47821;
const ENGINE = 'http://127.0.0.1:8765';

/** Sends the category of the current tab to the Hunch desktop app. Never the address or title. */
export class DhyanBrowserSensor {
  constructor(options = {}) {
    this.port = options.port || DEFAULT_PORT;
    this.token = options.token || '';
    this.onRefused = options.onRefused || (() => {});
    this.clientVersion = options.clientVersion || '1.0.0';
    // Browsers set the Origin header themselves. Tests pass their own socket to imitate that.
    this.createSocket = options.createSocket || ((url) => new WebSocket(url));

    this.stopped = false;
    this.ws = null;
    this.authenticated = false;
    this.heartbeatTimer = null;
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;

    this.currentDomainCat = 'unknown';
    this.currentSurface = 'other';
    this.currentVideoState = 'none';
    this.accumulatedScrolls = 0;
    this.tabActive = true;
  }

  start() {
    this.connect();
  }

  stop() {
    this.stopped = true;
    this.authenticated = false;
    clearInterval(this.heartbeatTimer);
    clearTimeout(this.reconnectTimer);
    this.ws?.close();
  }

  connect() {
    if (this.stopped) return;
    clearTimeout(this.reconnectTimer);
    let ws;
    try {
      ws = this.createSocket(`ws://127.0.0.1:${this.port}/ingest`);
    } catch (_) {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      this.send({ kind: 'auth', token: this.token, client: 'browser', clientVersion: this.clientVersion });
    };
    ws.onmessage = (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch (_) {
        return;
      }
      if (msg.kind === 'auth_ok') {
        this.reconnectAttempts = 0;
        this.authenticated = true;
        this.startHeartbeat(msg.config?.heartbeatSec || 5);
        this.emitTabCategory();
      }
    };
    ws.onclose = () => {
      this.authenticated = false;
      clearInterval(this.heartbeatTimer);
      this.scheduleReconnect();
    };
    ws.onerror = () => {
      // The close event that follows schedules the retry.
    };
  }

  scheduleReconnect() {
    if (this.stopped) return;
    // Still not let in after a few tries: the app may have forgotten this extension.
    if (this.reconnectAttempts >= 3) this.onRefused();
    const delay = Math.min(1000 * Math.pow(1.5, this.reconnectAttempts++), 30000);
    this.reconnectTimer = setTimeout(() => this.connect(), delay);
  }

  send(msg) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(msg));
  }

  startHeartbeat(heartbeatSec) {
    clearInterval(this.heartbeatTimer);
    const beat = () => this.send({ kind: 'ext_heartbeat', ts: Date.now() });
    beat();
    this.heartbeatTimer = setInterval(beat, heartbeatSec * 1000);
  }

  onTabUrlChange(urlStr, active = true) {
    this.tabActive = active;
    this.currentDomainCat = classifyUrl(urlStr);
    this.currentSurface = 'other';
    this.currentVideoState = 'none';
    this.emitTabCategory();
  }

  onContentUpdate(update) {
    if (update.surface) this.currentSurface = update.surface;
    if (update.videoState) this.currentVideoState = update.videoState;
    if (typeof update.scrollCount === 'number') this.accumulatedScrolls += update.scrollCount;
    this.emitTabCategory();
  }

  emitTabCategory() {
    if (!this.authenticated) return;
    this.send({
      kind: 'tab_category',
      ts: Date.now(),
      domainCat: this.currentDomainCat,
      surface: this.currentSurface,
      videoState: this.currentVideoState,
      scrollCount: this.accumulatedScrolls,
      tabActive: this.tabActive
    });
    this.accumulatedScrolls = 0;
  }
}

/**
 * Asks the desktop app to let this extension in. The person compares the code and clicks Allow once.
 * Resolves with the token, 'denied', or null when the app is not there to ask.
 */
export function pairWithApp({ port = DEFAULT_PORT, createSocket = (url) => new WebSocket(url), onCode = () => {} } = {}) {
  return new Promise((resolve) => {
    let ws;
    let keepAlive;
    const done = (result) => {
      clearInterval(keepAlive);
      resolve(result);
    };
    try {
      ws = createSocket(`ws://127.0.0.1:${port}/pair`);
    } catch (_) {
      done(null);
      return;
    }
    // Chrome stops an idle worker after 30 seconds, and the person may take longer than that.
    ws.onopen = () => { keepAlive = setInterval(() => { if (ws.readyState === 1) ws.send('{"kind":"wait"}'); }, 10000); };
    ws.onmessage = (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch (_) {
        return;
      }
      if (msg.kind === 'pair_code') onCode(String(msg.code));
      else if (msg.kind === 'paired' && typeof msg.token === 'string') done(msg.token);
      else if (msg.kind === 'denied') done('denied');
    };
    ws.onclose = () => done(null);
    ws.onerror = () => {};
  });
}

/** Answers page requests. Pages cannot reach the engine themselves, and never see the token. */
export function createEngineBridge({ getToken, fetchImpl = (...args) => fetch(...args) }) {
  let context = {};
  let contextAt = 0;

  const call = async (path, body) => {
    try {
      const res = await fetchImpl(`${ENGINE}${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { 'X-Hunch-Token': await getToken(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(4000)
      });
      return res.ok ? await res.json() : null;
    } catch (_) {
      return null;
    }
  };

  return {
    async classify({ url, title, allowed }) {
      if (Date.now() - contextAt > 10000) {
        contextAt = Date.now();
        context = (await call('/v1/flow/active-context')) || {};
      }
      const coding = Boolean(context.isCodingActiveRecently);
      return {
        verdict: classifyBrowserTab(url, title, coding, Boolean(context.studyModeActive), allowed ? [url] : []),
        coding,
        workspace: context.activeWorkspace || ''
      };
    },
    async park({ url, title, seconds, workspace }) {
      const saved = await call('/v1/flow/park-tab', {
        url, title, from_workspace: workspace || '', resumeTimestampSeconds: seconds || null
      });
      return { ok: saved !== null };
    },
    async study() {
      const on = await call('/v1/flow/study-mode', { active: true, durationMinutes: 60, source: 'browser' });
      contextAt = 0;
      return { ok: on !== null };
    }
  };
}

if (typeof chrome !== 'undefined' && chrome.runtime?.id) {
  let sensor = null;
  const bridge = createEngineBridge({
    getToken: async () => (await chrome.storage.local.get('ingestToken')).ingestToken || ''
  });

  const reportTab = (tab) => {
    if (tab?.active && tab.url) sensor?.onTabUrlChange(tab.url);
  };

  async function start() {
    sensor?.stop();
    sensor = null;
    const { ingestPort, ingestToken } = await chrome.storage.local.get(['ingestPort', 'ingestToken']);
    if (!ingestToken) {
      connectByItself();
      return;
    }
    sensor = new DhyanBrowserSensor({
      port: ingestPort,
      token: ingestToken,
      clientVersion: chrome.runtime.getManifest().version,
      onRefused: () => connectByItself()
    });
    sensor.start();
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    reportTab(tab);
  }
  let asking = false;
  let askedAt = 0;
  // Tries quietly until the desktop app answers. A refusal is remembered until the person asks again.
  async function connectByItself() {
    if (asking || Date.now() - askedAt < 30000) return;
    asking = true;
    askedAt = Date.now();
    try {
      const { ingestPort, pairDenied } = await chrome.storage.local.get(['ingestPort', 'pairDenied']);
      if (pairDenied) return;
      const result = await pairWithApp({ port: ingestPort, onCode: (pairCode) => chrome.storage.local.set({ pairCode }) });
      await chrome.storage.local.remove('pairCode');
      if (result === 'denied') await chrome.storage.local.set({ pairDenied: true });
      else if (result) await chrome.storage.local.set({ ingestToken: result });
    } finally {
      asking = false;
    }
  }

  // Chrome restarts this worker whenever it likes, so events wait for the settings to load.
  let ready = start();

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.ingestPort || changes.ingestToken) ready = start();
  });
  chrome.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') chrome.runtime.openOptionsPage();
  });
  chrome.tabs.onActivated.addListener(async ({ tabId }) => {
    await ready;
    reportTab(await chrome.tabs.get(tabId).catch(() => null));
  });
  chrome.tabs.onUpdated.addListener(async (_tabId, change, tab) => {
    if (!change.url) return;
    await ready;
    reportTab(tab);
  });

  const handlers = {
    content_update: async (message, sender) => {
      await ready;
      if (sender.tab?.active) sensor?.onContentUpdate(message);
      if (!sensor) connectByItself();
      return { ok: true };
    },
    status: async () => {
      await ready;
      return { connected: Boolean(sensor?.authenticated) };
    },
    connect: async () => {
      await chrome.storage.local.remove('pairDenied');
      askedAt = 0;
      connectByItself();
      return { ok: true };
    },
    classify: (message) => bridge.classify(message),
    park: (message) => bridge.park(message),
    study: () => bridge.study()
  };
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    const handler = Object.hasOwn(handlers, message?.type) ? handlers[message.type] : null;
    if (!handler || sender.id !== chrome.runtime.id) return false;
    handler(message, sender).then(reply, () => reply({ ok: false }));
    return true;
  });
}
