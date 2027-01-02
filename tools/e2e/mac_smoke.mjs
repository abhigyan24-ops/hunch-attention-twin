// Starts the packaged Mac app the way a person would and checks the parts that only exist on macOS.
// Usage: node tools/e2e/mac_smoke.mjs <path to Hunch.app> <folder with playwright installed>
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [bundle, modules] = process.argv.slice(2);
const { _electron: electron } = createRequire(path.resolve(modules, 'package.json'))('playwright');
const failures = [];
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Screenshots go into the job log, so they can be read back without downloading anything.
const shot = (name, buffer) => console.log(`SHOT ${name} ${buffer.toString('base64')}`);
const engines = () => { try { return execFileSync('pgrep', ['-f', 'Resources/engine/dhyan-engine']).toString().trim(); } catch { return ''; } };

const program = (app) => path.join(app, 'Contents/MacOS/Hunch');

// The app exactly as shipped has to start and bring up its engine.
const shipped = spawn(program(path.resolve(bundle)), [], { stdio: 'inherit' });
for (let i = 0; i < 90 && !engines(); i++) await sleep(1000);
check(shipped.exitCode === null && engines() !== '', 'the app as shipped starts its engine');
shipped.kill();
for (let i = 0; i < 30 && (engines() || (shipped.exitCode === null && shipped.signalCode === null)); i++) await sleep(1000);

// Playwright drives an app through Node's inspector, which the shipped app refuses. The checks below run
// on a temporary copy with only that switch turned back on.
const { flipFuses, FuseVersion, FuseV1Options } = createRequire(new URL('../../laptop/package.json', import.meta.url))('@electron/fuses');
const copy = path.join(mkdtempSync(path.join(os.tmpdir(), 'hunch-smoke-')), 'Hunch.app');
execFileSync('ditto', [path.resolve(bundle), copy]);
await flipFuses(copy, { version: FuseVersion.V1, resetAdHocDarwinSignature: true, [FuseV1Options.EnableNodeCliInspectArguments]: true });

const app = await electron.launch({ executablePath: program(copy), timeout: 60000 });
app.process().stdout.on('data', (d) => process.stdout.write(`[app] ${d}`));
app.process().stderr.on('data', (d) => process.stdout.write(`[app:err] ${d}`));
try {
  let panel, pet;
  for (let i = 0; i < 90 && !(panel && pet); i++) {
    panel = app.windows().find((w) => w.url().includes('view=panel'));
    pet = app.windows().find((w) => w.url().includes('index.html') && !w.url().includes('view=panel'));
    await sleep(1000);
  }
  check(Boolean(panel && pet), 'the panel and the widget both open');
  if (!panel || !pet) throw new Error('windows missing');

  let snapshot;
  for (let i = 0; i < 60; i++) {
    snapshot = await panel.evaluate(() => window.dhyan.snapshot());
    if (snapshot.engine === 'ready' && snapshot.diagnostics.eventsWritten > 0) break;
    await sleep(1000);
  }
  check(snapshot.engine === 'ready', `the bundled engine runs (status ${snapshot.engine})`);
  check(snapshot.diagnostics.eventsWritten > 0, `the front app is noticed (events ${snapshot.diagnostics.eventsWritten}, adapter errors ${snapshot.diagnostics.adapterErrors})`);
  check(existsSync(path.join(os.homedir(), '.dhyan', 'endpoint.json')), 'the VS Code and browser extensions can find the app');

  const state = await app.evaluate(({ app, BrowserWindow, globalShortcut, screen }) => {
    const widget = BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes('view=panel'));
    const area = screen.getPrimaryDisplay().workArea, before = widget.getBounds();
    // The widget's box sits inside a larger window, which has to be able to hang above the menu bar.
    widget.setBounds({ ...before, x: area.x, y: area.y - 60 });
    const moved = widget.getBounds();
    widget.setBounds(before);
    return {
      area, asked: area.y - 60, got: moved.y, allSpaces: widget.isVisibleOnAllWorkspaces(), onTop: widget.isAlwaysOnTop(),
      dock: app.dock.isVisible(), widgetKey: globalShortcut.isRegistered('Control+Alt+P'), panelKey: globalShortcut.isRegistered('Control+Alt+D'),
    };
  });
  check(state.onTop && state.allSpaces, 'the widget stays on top on every desktop');
  check(state.got === state.asked, `the widget can reach the top edge (asked y=${state.asked}, got y=${state.got})`);
  check(state.dock, 'Hunch keeps its Dock icon');
  check(state.widgetKey && state.panelKey, 'the keyboard shortcuts are registered');

  // The panel opens with a welcome dialog on a new install; skip it for the screenshots.
  shot('welcome', await panel.screenshot({ type: 'jpeg', quality: 55, scale: 'css' }));
  await panel.getByRole('button', { name: 'Start using Hunch' }).click({ timeout: 3000 }).catch(() => {});
  await panel.keyboard.press('Meta+4');
  await sleep(1000);
  check((await panel.locator('body').innerText()).includes('⌘ 1 to 4'), 'Command+4 opens Settings, which shows Mac shortcut names');
  shot('settings', await panel.screenshot({ type: 'jpeg', quality: 55, scale: 'css' }));
  try {
    execFileSync('screencapture', ['-x', '-t', 'jpg', '/tmp/screen.jpg']);
    execFileSync('sips', ['-Z', '1200', '/tmp/screen.jpg']);
    shot('screen', readFileSync('/tmp/screen.jpg'));
  } catch (error) { console.log('No screen capture:', error.message); }

  // Closing the panel must leave Hunch collecting, and the Dock icon must bring it back.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('view=panel')).close());
  await sleep(1000);
  const reopened = await app.evaluate(async ({ app, BrowserWindow }) => {
    const closed = BrowserWindow.getAllWindows().length === 1;
    app.emit('activate');
    return closed && BrowserWindow.getAllWindows().length === 2;
  });
  check(reopened, 'the panel closes and the Dock icon reopens it');
} finally {
  const logs = path.join(os.homedir(), 'Library/Application Support/dhyan-laptop/logs');
  if (existsSync(logs)) for (const file of readdirSync(logs)) console.log(`--- ${file}\n${readFileSync(path.join(logs, file), 'utf8').slice(-4000)}`);
  await app.close().catch(() => {});
}
await sleep(5000);
check(engines() === '', 'quitting Hunch also stops the engine');
if (failures.length) { console.error(`${failures.length} check(s) failed`); process.exit(1); }
