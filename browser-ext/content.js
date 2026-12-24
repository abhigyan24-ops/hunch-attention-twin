// Reports what kind of page is in front (feed, video, chat) and how much it is scrolled.
// On YouTube, Reddit and social sites it can also show a small notice after a while.
// The page's address and title stay inside the extension unless you choose to save the tab.

(function () {
  if (window.top !== window) return;

  const MINUTE = 60_000;
  const SNOOZE = 15 * MINUTE;
  let scrollCount = 0;
  let dwellSeconds = 0;
  let snoozeUntil = 0;
  let lastUrl = location.href;
  let notice = null;
  let checking = false;
  const allowed = new Set();

  const host = location.hostname.toLowerCase();
  const on = (domain) => host === domain || host.endsWith(`.${domain}`);
  const monitored = [
    'youtube.com', 'reddit.com', 'instagram.com', 'tiktok.com', 'x.com', 'twitter.com', 'facebook.com', 'netflix.com'
  ].some(on);

  function detectSurface() {
    const path = location.pathname;
    if (path.startsWith('/shorts') || path.startsWith('/reel')) return 'shorts';
    if (path.startsWith('/watch') || on('netflix.com') || on('twitch.tv')) return 'watch';
    if (on('whatsapp.com') || on('telegram.org') || path.startsWith('/channels/')) return 'chat';
    if (path.includes('/edit') || on('docs.google.com') || on('notion.so')) return 'editor';
    if (path === '/' || path.startsWith('/feed') || path.startsWith('/home')) return 'feed';
    return 'other';
  }

  function detectVideoState() {
    const videos = [...document.querySelectorAll('video')];
    if (videos.length === 0) return 'none';
    return videos.some((v) => !v.paused && !v.ended && v.currentTime > 0) ? 'playing' : 'paused';
  }

  const videoSeconds = () => Math.floor(document.querySelector('video')?.currentTime || 0);
  const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  /** Resolves to null when the extension was updated or removed while this page stayed open. */
  async function ask(message) {
    try {
      return await chrome.runtime.sendMessage(message);
    } catch (_) {
      return null;
    }
  }

  window.addEventListener('scroll', () => { scrollCount += 1; }, { passive: true });

  function report() {
    // Only the tab in front counts. Background tabs would overwrite it.
    if (document.visibilityState !== 'visible') return;
    void ask({ type: 'content_update', surface: detectSurface(), videoState: detectVideoState(), scrollCount });
    scrollCount = 0;
  }
  setInterval(report, 5000);
  setTimeout(report, 500);

  const STYLE = `
    :host { all: initial; }
    .notice {
      position: fixed; top: 16px; right: 16px; z-index: 2147483647; width: min(360px, calc(100vw - 32px));
      box-sizing: border-box; padding: 16px; border-radius: 16px; border: 1px solid #2f3b34;
      background: #19211c; color: #eef3ef; box-shadow: 0 12px 32px rgb(0 0 0 / 0.4);
      font: 14px/1.45 "Segoe UI", system-ui, -apple-system, sans-serif; animation: enter 0.2s ease-out;
    }
    p { margin: 0 0 12px; padding-right: 24px; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; }
    button { font: inherit; font-weight: 600; cursor: pointer; border-radius: 10px; padding: 7px 14px; border: 1px solid #45544b; background: transparent; color: #eef3ef; }
    button:hover { background: #222c26; }
    button:first-child { background: #a5e08d; border-color: #a5e08d; color: #10240f; }
    button:disabled { opacity: 0.6; cursor: default; }
    button:focus-visible { outline: 2px solid #ffffff; outline-offset: 2px; }
    .close { position: absolute; top: 8px; right: 8px; width: 32px; height: 32px; padding: 0; border: 0; background: transparent !important; color: #a7b5ac !important; font-size: 18px; }
    @keyframes enter { from { opacity: 0; transform: translateY(-8px); } }
    @media (prefers-reduced-motion: reduce) { .notice { animation: none; } }
  `;

  function closeNotice() {
    notice?.remove();
    notice = null;
  }

  function snooze() {
    snoozeUntil = Date.now() + SNOOZE;
    closeNotice();
  }

  /** Shows one notice. Each action gets a function that replaces the text, for the result. */
  function showNotice(text, actions) {
    closeNotice();
    notice = document.createElement('div');
    const root = notice.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = STYLE;
    const box = document.createElement('div');
    box.className = 'notice';
    box.setAttribute('role', 'status');
    const message = document.createElement('p');
    message.textContent = text;
    const row = document.createElement('div');
    row.className = 'actions';
    const say = (result) => { message.textContent = result; };
    for (const [label, run] of actions) {
      const button = document.createElement('button');
      button.textContent = label;
      button.addEventListener('click', async () => {
        for (const other of row.children) other.disabled = true;
        await run(say);
        for (const other of row.children) other.disabled = false;
      });
      row.append(button);
    }
    const close = document.createElement('button');
    close.className = 'close';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Close');
    close.addEventListener('click', snooze);
    box.append(message, row, close);
    root.append(style, box);
    document.documentElement.append(notice);
  }

  const saveTab = (workspace) => async (say) => {
    const seconds = videoSeconds();
    const result = await ask({ type: 'park', url: location.href, title: document.title || host, seconds, workspace });
    if (!result?.ok) {
      say('Not saved. Open the Hunch desktop app and try again.');
      return;
    }
    say(seconds > 0 ? `Saved at ${clock(seconds)}. Find it under Insights in Hunch.` : 'Saved. Find it under Insights in Hunch.');
    snoozeUntil = Date.now() + SNOOZE;
    await new Promise((resolve) => setTimeout(resolve, 2500));
    closeNotice();
  };

  async function check() {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      dwellSeconds = 0;
      closeNotice();
    }
    if (notice || checking || document.visibilityState !== 'visible' || Date.now() < snoozeUntil) return;
    dwellSeconds += 1;
    if (dwellSeconds < 90 || dwellSeconds % 10 !== 0) return;

    checking = true;
    const page = await ask({ type: 'classify', url: location.href, title: document.title, allowed: allowed.has(location.href) });
    checking = false;
    if (!page || notice) return;

    if (page.verdict === 'HIGH_DOPAMINE_SHORTS') {
      showNotice('You have been watching Shorts for a while.', [
        ['Leave Shorts', () => { location.href = 'https://www.youtube.com/feed/subscriptions'; }],
        ['Save for later', saveTab(page.workspace)]
      ]);
    } else if (page.verdict === 'ASK_STUDY_CONFIRMATION' && dwellSeconds >= 480) {
      showNotice('Are you studying from this video?', [
        ['Yes, for 60 minutes', async (say) => {
          allowed.add(location.href);
          const result = await ask({ type: 'study' });
          say(result?.ok ? 'Study mode is on for 60 minutes.' : 'This video is allowed. Study mode needs the Hunch desktop app.');
          await new Promise((resolve) => setTimeout(resolve, 2500));
          closeNotice();
        }],
        ['Save for later', saveTab(page.workspace)]
      ]);
    } else if (page.verdict === 'PURE_SOCIAL_DRIFT' && dwellSeconds >= 240 && page.coding) {
      showNotice(page.workspace ? `You were coding in ${page.workspace} a few minutes ago.` : 'You were coding a few minutes ago.', [
        ['Save for later', saveTab(page.workspace)],
        ['This is for work', () => { allowed.add(location.href); closeNotice(); }]
      ]);
    }
  }
  if (monitored) setInterval(() => void check(), 1000);
})();
