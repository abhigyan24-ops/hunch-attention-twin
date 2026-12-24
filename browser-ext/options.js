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
  const { ingestToken } = await chrome.storage.local.get('ingestToken');
  $('status').textContent = connected ? 'Connected to the desktop app.'
    : ingestToken ? 'Not connected. Check that Hunch is open and has this extension ID.'
    : 'Not connected yet. Follow the two steps below.';
  $('status').className = connected ? 'on' : '';
}
await refresh();
setInterval(refresh, 3000);
