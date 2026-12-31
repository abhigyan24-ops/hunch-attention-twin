# Changelog

All notable changes to **Hunch** (`hunch-attention-twin`) are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

---

## [2.1.0] - 2026-12-31

### Added: scan to pair
- The computer shows a QR code and the phone scans it, with nothing to type.
- Pairing now works on any network, through a relay on Cloudflare's free plan (relay-worker/). Use this Wi-Fi only keeps it local.

### Fixed: phone could not connect
- The computer could offer the address of a VirtualBox or other virtual adapter, which a phone cannot reach.
- The phone kept the address from a failed attempt and stopped searching. It now searches again, uses only an address it can connect to, and leaves a typed address alone.

### Fixed: found in review
- A hosted relay closed the link when the phone sent something to the desk.
- A malformed request could stop browser extensions from asking to connect until a restart.
- If some files could not be deleted, Delete all my data forgot to try again and said nothing.

### Fixed: found on Windows
- The paired phone card said "Connected" twice, and the pairing screen did not mention that a Public network blocks phones.
- The widget and the dot display showed 99 minutes for any session longer than that.
- Routine engine start-up lines were written to the error log as warnings.

### Fixed: engine left running
- If the desktop app crashed or was forced to close, the engine stayed running and the next start said the port was in use. The engine now stops when the app is gone.

### Added: relay on AWS
- `relay/aws/` sets up the relay on Amazon Lightsail with one command, with TLS, a budget alert and a teardown script.
- The relay drops connections that stop answering, so a phone that changed networks can rejoin.

### Added: devices connect by themselves
- The browser extension asks the Windows app to connect. You compare a code and allow it once.
- The phone finds the laptop on the Wi-Fi, so there is no address to type, and reconnects when the laptop's address changes.

### Changed: Windows pet
- The floating pet is now a small chip, about a quarter of the area of the old one. It shows the time left in a session, a warning when you drift and how many alerts are held.

### Fixed: Windows pet
- Pip can be dragged to any part of the screen and onto other monitors, and a drag no longer opens Hunch by mistake.

### Changed: new look everywhere
- A developer-tool look on the phone, Windows, website and extensions: a processor-chip icon, a dot matrix display, new fonts (Doto and Geist Mono), a mint accent, flat panels and a dark theme by default. The rules are in `brand/BRAND.md`.
- The Windows app has a status line for connections, numbered navigation, tasks shown as a menu and session length as a level meter.
- The phone app has the display on its home and running screens, a welcome screen and a daily focus goal.

### Added: modes
- Standard, Deep, Sprint, Quiet and Auto, on Windows and the phone. A mode sets the session length, how soon Hunch nudges you and the accent colour. Standard behaves as before.

### Removed
- The What-if screen, on Windows and the phone.

### Added: desktop app
- A redesigned Focus screen with the display at the top.
- A daily focus goal with a progress bar, and a count of the days you reached it in the past week.
- Session history, kept only on your computer, with a button to delete it. A Windows notification tells you when a session ends.
- Ctrl+K search for every action, Ctrl+1 to 4 for the tabs, a welcome screen and a Settings tab with light and dark themes.
- A rain focus sound. Focus sound moved to the Focus screen and now reacts to calls and builds on every tab.
- Faster to open (the window's code is less than half the size), a sharper display on scaled screens, a still display when Windows animations are off, and a page language for screen readers.

### Fixed: phone
- The model now judges real alerts. App categories used different names in two places, so most alerts were rejected and never got an estimate.
- A group of alerts is no longer hidden together. Before, one held alert could hide a one-time code from the same app.
- Alerts that you bring back stay visible. They used to be held again because Android gives them a new post time.
- Held alerts return when the session ends, also after the app was restarted.
- If Android refuses to hide an alert, the app records it as shown.
- Blocked apps, bedtime, the feed timer and Study pass use your real settings.
- Trusted senders are matched with a random key made on your phone. **Add your trusted senders again after updating.**
- The app blocker covers a blocked app reliably, also when it was already open. "Allow it for one minute" now ends after a minute, and opening Hunch no longer shows an old block screen.
- Settings survive a restart. "Forget today" and "Delete everything on this phone" remove everything they name.
- Pip rests when nothing happens, so the open app uses far less battery.

### Fixed: desktop, extensions and engine
- Insights no longer shows a made-up focus length or cause before you have finished a focus streak.
- Insights names a best or riskiest hour only when that hour had focused time or a distraction.
- Insights says when it cannot read your data, instead of loading forever.
- The VS Code and browser extensions connect to the desktop app. Each installation has its own token.
- The focus model trains on real laptop activity. Earlier versions never sent it any outcomes, so it stayed on its starting weights.
- "Reset" clears every table and the trained model. "Forget today" deletes today's records.
- The demo data uses the current event format, and two more contract checks run on every change.
- SciPy is pinned, because newer versions break the engine on a fresh install.

### Changed
- Insights and the Lab show recorded numbers only, and say so when there is not enough data.
- Shorter, plainer text in the phone app, the desktop panel and the website.

### Removed
- Screens that showed fixed example values as if they were personal, and phone code that nothing used.
- Planning documents, audit reports, prompts and old test output.

## [2.0.0] - 2026-11-15

Renamed from Dhyan to Hunch. This version exists as a draft and was not published.

### Added
- A focus forecast on the laptop: a small logistic model that estimates how long the current focus streak will last.
- Bedtime detection on the phone from screen-off times, with a manual setting.
- Study mode in the browser extension, and a notice on YouTube Shorts and other feeds.
- A Quick Settings tile and a home-screen widget on Android.
- An update check against GitHub Releases.
- An encrypted recovery file for the bedtime setting on the phone.
- Step-by-step permission screens on the phone.

### Changed
- The Android app is signed with a permanent key.
- SQLite uses write-ahead logging, and a day starts at 4 AM so late work counts for the evening before.
- Pairing ignores virtual network adapters.

### Known at the time
- Walk-away detection, flip to focus and call pausing were written and tested but not connected to the app.
- The nudge selection model (LinUCB) had no source of feedback, and weights were not shared between devices.

---

## [1.0.0-beta.1] - 2026-10-31
- Initial public beta release under Dhyan.
- Local telemetry ingestion over WebSocket port 8765.
- Basic break detector and focus session timer in VS Code.
- Electron companion panel with prototype insights.
