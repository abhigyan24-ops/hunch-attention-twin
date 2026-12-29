const $ = (id) => document.getElementById(id);

$('extension-id').value = chrome.runtime.id;
$('copy').addEventListener('click', async () => {
  await navigator.clipboard.writeText(chrome.runtime.id);
  $('copy').textContent = 'Copied';
  setTimeout(() => { $('copy').textContent = 'Copy'; }, 1500);
});

const stored = await chrome.storage.local.get(['ingestPort', 'ingestToken']);
$('port').value = stored.ingestPort || 47821;
$('token').value = stored.ingestToken || '';

$('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  await chrome.storage.local.set({ ingestToken: $('token').value.trim(), ingestPort: Number($('port').value) || 47821 });
  $('status').textContent = 'Saved. Connecting.';
  $('status').className = '';
  setTimeout(refresh, 1500);
});

async function refresh() {
  const { connected } = (await chrome.runtime.sendMessage({ type: 'status' }).catch(() => null)) || {};
  const { pairCode, pairDenied } = await chrome.storage.local.get(['pairCode', 'pairDenied']);
  $('status').textContent = connected ? 'Connected to the desktop app.'
    : pairCode ? `Click Allow in Hunch on this computer. It should show the code ${pairCode}.`
    : pairDenied ? 'Blocked in the desktop app. Press Connect to ask again.'
    : 'Not connected. Open Hunch on this computer and this connects by itself.';
  $('retry').hidden = Boolean(connected || pairCode);
  $('status').className = connected ? 'on' : '';
}
$('retry').addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'connect' }).catch(() => null);
  setTimeout(refresh, 1000);
});

// Opening this page is asking to connect, unless it was refused before.
const { pairDenied } = await chrome.storage.local.get('pairDenied');
if (!pairDenied) chrome.runtime.sendMessage({ type: 'status' }).catch(() => null);
await refresh();
setInterval(refresh, 3000);
