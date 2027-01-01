# Open-source projects that could help Hunch

Stars, last push, license and archived state were read from the GitHub API on 2027-01-01. The "better than Hunch" notes and verdicts are a judgment from each project's purpose and description; their code was not reviewed.

**Verdicts:** *use* (already in Hunch or added now), *learn* (copy the idea, not the code), *leave*.

Rules applied: Hunch is Apache-2.0, so nothing is copied from GPL or AGPL projects. Everything must run on the device with no telemetry and no account. If about 50 lines of our own do the job, no package is added.

## 1. Predicting focus and the right moment

| Project | License | Stars | Last push | Verdict | What it does better, and why that verdict |
|---|---|---:|---|---|---|
| [hmmlearn/hmmlearn](https://github.com/hmmlearn/hmmlearn) | BSD-3-Clause | 3,466 | 2024-10-31 | use | Already used for the fatigue model. Quiet since 2024, so watch it. |
| [CamDavidsonPilon/lifelines](https://github.com/CamDavidsonPilon/lifelines) | MIT | 2,638 | 2026-03-07 | use | Already used by the engine for stickiness survival curves. |
| [VowpalWabbit/vowpal_wabbit](https://github.com/VowpalWabbit/vowpal_wabbit) | custom or mixed | 8,760 | 2026-10-15 | learn | Mature contextual bandits with off-policy evaluation. Large native library; Hunch's decisions are few and small. |
| [online-ml/river](https://github.com/online-ml/river) | BSD-3-Clause | 6,171 | 2026-12-31 | learn | Learns one event at a time instead of refitting. Worth trying only if refits become slow. |
| [google-ai-edge/LiteRT](https://github.com/google-ai-edge/LiteRT) | Apache-2.0 | 3,806 | 2027-01-01 | learn | Small on-device inference on Android. Hunch has no model that needs it. |
| [deepcharles/ruptures](https://github.com/deepcharles/ruptures) | BSD-2-Clause | 2,152 | 2026-12-22 | learn | Finds the moment behaviour changes. A possible way to spot the end of a focus block. |
| [scikit-learn-contrib/MAPIE](https://github.com/scikit-learn-contrib/MAPIE) | BSD-3-Clause | 1,739 | 2026-12-30 | learn | Honest confidence ranges (conformal). The engine already has a small conformal module to check against it. |
| [david-cortes/contextualbandits](https://github.com/david-cortes/contextualbandits) | BSD-2-Clause | 845 | 2026-12-31 | learn | Many bandit algorithms to compare against. More than Hunch needs. |
| [st-tech/zr-obp](https://github.com/st-tech/zr-obp) | Apache-2.0 | 725 | 2024-06-03 | learn | Estimates how a new policy would have done from old logs. Good idea for judging nudge rules; stale. |
| [fidelity/mabwiser](https://github.com/fidelity/mabwiser) | Apache-2.0 | 302 | 2024-09-05 | learn | Clean bandit API with seeded tests. Quiet since 2024, and our own sampling is a few lines. |
| [bayesian-optimization/BayesianOptimization](https://github.com/bayesian-optimization/BayesianOptimization) | MIT | 8,781 | 2026-12-21 | leave | Hunch has no expensive settings to tune. |
| [py-why/dowhy](https://github.com/py-why/dowhy) | MIT | 8,469 | 2026-12-26 | leave | Shipped with the engine but never imported. Removed in this work. |
| [tensorflow/examples](https://github.com/tensorflow/examples) | Apache-2.0 | 8,281 | 2026-12-29 | leave | Samples only. |
| [pytorch/executorch](https://github.com/pytorch/executorch) | custom or mixed | 5,279 | 2027-01-01 | leave | Same reason as ONNX Runtime. |
| [py-why/EconML](https://github.com/py-why/EconML) | custom or mixed | 4,908 | 2026-12-21 | leave | Shipped with the engine but never imported. Removed in this work. |
| [jmschrei/pomegranate](https://github.com/jmschrei/pomegranate) | MIT | 3,549 | 2025-03-06 | leave | Would pull in PyTorch. |
| [facebookresearch/Pearl](https://github.com/facebookresearch/Pearl) | MIT | 3,042 | 2026-12-08 | leave | Same as above. |
| [tensorflow/agents](https://github.com/tensorflow/agents) | Apache-2.0 | 3,033 | 2026-01-16 | leave | Reinforcement learning stack far bigger than the problem. |
| [maxpumperla/hyperas](https://github.com/maxpumperla/hyperas) | MIT | 2,172 | 2023-01-05 | leave | Dead and needs Keras. |
| [linkedin/greykite](https://github.com/linkedin/greykite) | BSD-2-Clause | 1,858 | 2025-02-20 | leave | Forecasting for business series; stale. |
| [sebp/scikit-survival](https://github.com/sebp/scikit-survival) | GPL-3.0 | 1,338 | 2027-01-01 | leave | GPL-3.0, so no code may be copied, and lifelines already covers it. |
| [google-ai-edge/litert-torch](https://github.com/google-ai-edge/litert-torch) | Apache-2.0 | 1,126 | 2026-12-31 | leave | Only useful if Hunch trained PyTorch models. |
| [havakv/pycox](https://github.com/havakv/pycox) | BSD-2-Clause | 1,004 | 2024-09-04 | leave | Deep survival models need far more data than one person produces. |
| [scikit-multiflow/scikit-multiflow](https://github.com/scikit-multiflow/scikit-multiflow) | BSD-3-Clause | 802 | 2023-11-02 | leave | Merged into River; no longer maintained. |
| [ott-jax/ott](https://github.com/ott-jax/ott) | Apache-2.0 | 781 | 2026-11-20 | leave | Optimal transport is not a problem Hunch has. |
| [deel-ai/puncc](https://github.com/deel-ai/puncc) | none reported | 418 | 2026-12-23 | leave | Same idea as MAPIE; GitHub reports no license. |
| [microsoft/onnxruntime](https://github.com/microsoft/onnxruntime) | MIT | 397 | 2027-01-01 | leave | Large runtime; the phone has no model to run in it. |
| [fidelity/mab2rec](https://github.com/fidelity/mab2rec) | none reported | 162 | 2026-07-10 | leave | Built for recommenders; GitHub reports no license. |

## 2. Notifications and app limits on Android

| Project | License | Stars | Last push | Verdict | What it does better, and why that verdict |
|---|---|---:|---|---|---|
| [ankidroid/Anki-Android](https://github.com/ankidroid/Anki-Android) | GPL-3.0 | 12,588 | 2027-01-01 | learn | Strong large-project testing and accessibility habits. Ideas only (GPL). |
| [d4rken-org/sdmaid-se](https://github.com/d4rken-org/sdmaid-se) | GPL-3.0 | 8,931 | 2027-01-01 | learn | Very careful accessibility-service use and disclosure texts. Ideas only (GPL). |
| [tasks/tasks](https://github.com/tasks/tasks) | GPL-3.0 | 5,931 | 2027-01-01 | learn | Good reminder timing and notification channels. Ideas only (GPL). |
| [markusfisch/BinaryEye](https://github.com/markusfisch/BinaryEye) | MIT | 2,616 | 2027-01-01 | learn | Scans QR codes with ZXing and no Google services. The way out of Google's scanner if its statistics matter. |
| [akaMrNagar/Mindful](https://github.com/akaMrNagar/Mindful) | GPL-2.0 | 913 | 2025-08-27 | learn | Richer app limits and screen-time screens. Ideas only (GPL). |
| [FossifyOrg/Launcher](https://github.com/FossifyOrg/Launcher) | GPL-3.0 | 762 | 2027-01-01 | learn | Simple app listing without broad permissions. Ideas only (GPL). |
| [RikkaApps/Shizuku](https://github.com/RikkaApps/Shizuku) | Apache-2.0 | 38,579 | 2025-06-18 | leave | Gives apps adb-level power. That widens what a bug in Hunch could do. |
| [samolego/Canta](https://github.com/samolego/Canta) | LGPL-3.0 | 9,044 | 2026-12-31 | leave | Same. |
| [aistra0528/Hail](https://github.com/aistra0528/Hail) | GPL-3.0 | 8,017 | 2026-12-26 | leave | Freezing apps needs Shizuku or root. |
| [M66B/NetGuard](https://github.com/M66B/NetGuard) | GPL-3.0 | 4,120 | 2026-08-01 | leave | A VPN firewall is a different product. |
| [zacharee/InstallWithOptions](https://github.com/zacharee/InstallWithOptions) | MIT | 3,649 | 2026-12-29 | leave | Installer tool, unrelated. |
| [dessalines/thumb-key](https://github.com/dessalines/thumb-key) | AGPL-3.0 | 1,620 | 2027-01-01 | leave | Keyboard, unrelated. |
| [adrielcafe/lyricist](https://github.com/adrielcafe/lyricist) | MIT | 813 | 2026-07-21 | leave | Translation helper; Hunch is English only today. |
| [openhab/openhab-android](https://github.com/openhab/openhab-android) | EPL-2.0 | 655 | 2026-12-31 | leave | Home automation, unrelated. |
| [mpcjanssen/simpletask-android](https://github.com/mpcjanssen/simpletask-android) | GPL-3.0 | 565 | 2023-11-25 (archived) | leave | Archived. |
| [SimpleMobileTools/Simple-App-Launcher](https://github.com/SimpleMobileTools/Simple-App-Launcher) | GPL-3.0 | 456 | 2024-06-11 | leave | GPL and no longer the active fork. |

## 3. Time tracking and focus apps

| Project | License | Stars | Last push | Verdict | What it does better, and why that verdict |
|---|---|---:|---|---|---|
| [super-productivity/super-productivity](https://github.com/super-productivity/super-productivity) | MIT | 25,103 | 2027-01-01 | learn | Better daily planning and local backup and sync. |
| [ActivityWatch/activitywatch](https://github.com/ActivityWatch/activitywatch) | MPL-2.0 | 20,322 | 2027-01-01 | learn | Years of work on idle detection and merging heartbeats. |
| [hovancik/stretchly](https://github.com/hovancik/stretchly) | BSD-2-Clause | 6,731 | 2026-12-24 | learn | Delays breaks during presentations and do-not-disturb. |
| [Splode/pomotroid](https://github.com/Splode/pomotroid) | MIT | 5,681 | 2026-10-09 | learn | Calm, readable timer screens. |
| [zidoro/pomatez](https://github.com/zidoro/pomatez) | MIT | 4,943 | 2026-05-19 | learn | Full-screen break that is hard to ignore. |
| [ActivityWatch/aw-watcher-web](https://github.com/ActivityWatch/aw-watcher-web) | MPL-2.0 | 590 | 2027-01-01 | learn | Tracks tabs with fewer permissions in mind. |
| [wakatime/wakatime-cli](https://github.com/wakatime/wakatime-cli) | BSD-3-Clause | 473 | 2026-12-14 | learn | Offline queue for editor activity. |
| [ActivityWatch/aw-android](https://github.com/ActivityWatch/aw-android) | MPL-2.0 | 294 | 2027-01-01 | learn | Reads app usage on Android without an accessibility service. |
| [ActivityWatch/aw-watcher-window](https://github.com/ActivityWatch/aw-watcher-window) | MPL-2.0 | 136 | 2026-12-31 | learn | Handles foreground-window corner cases on Windows. |
| [ActivityWatch/aw-watcher-afk](https://github.com/ActivityWatch/aw-watcher-afk) | MPL-2.0 | 82 | 2027-01-01 | learn | Clear rules for when someone is away from the keyboard. |
| [solidtime-io/solidtime](https://github.com/solidtime-io/solidtime) | AGPL-3.0 | 9,212 | 2026-12-28 | leave | Server time tracker; AGPL. |
| [kimai/kimai](https://github.com/kimai/kimai) | AGPL-3.0 | 5,248 | 2026-12-31 | leave | Server product for teams; AGPL. |
| [nuttyartist/notes](https://github.com/nuttyartist/notes) | MPL-2.0 | 4,276 | 2026-11-08 | leave | Notes app, unrelated. |
| [jmaupetit/Watson](https://github.com/jmaupetit/Watson) | MIT | 2,560 | 2026-12-28 | leave | Command line only. |
| [GothenburgBitFactory/timewarrior](https://github.com/GothenburgBitFactory/timewarrior) | MIT | 1,682 | 2027-01-01 | leave | Command line only. |
| [samg/timetrap](https://github.com/samg/timetrap) | custom or mixed | 1,512 | 2026-12-28 | leave | Command line only. |
| [YetAnotherPomodoroApp/YAPA-2](https://github.com/YetAnotherPomodoroApp/YAPA-2) | MIT | 575 | 2026-12-13 | leave | Windows-only timer with nothing new. |

## 4. Safe sync between phone and laptop

| Project | License | Stars | Last push | Verdict | What it does better, and why that verdict |
|---|---|---:|---|---|---|
| [websockets/ws](https://github.com/websockets/ws) | MIT | 22,868 | 2027-01-01 | use | Already used by the desktop app and relays. Updated in this work. |
| [localsend/localsend](https://github.com/localsend/localsend) | Apache-2.0 | 107,815 | 2026-12-25 | learn | Finds devices on the same Wi-Fi reliably and works without a relay. |
| [syncthing/syncthing](https://github.com/syncthing/syncthing) | MPL-2.0 | 92,427 | 2027-01-01 | learn | Device IDs and reconnect logic that survive network changes. |
| [schollz/croc](https://github.com/schollz/croc) | MIT | 41,313 | 2027-01-01 | learn | Relay design with per-room limits. |
| [FiloSottile/age](https://github.com/FiloSottile/age) | BSD-3-Clause | 25,204 | 2026-12-01 | learn | Simple encrypted file format with its work factor written inside the file. Our backup envelope lacks that. |
| [magic-wormhole/magic-wormhole](https://github.com/magic-wormhole/magic-wormhole) | MIT | 23,200 | 2026-12-27 | learn | Short codes made safe with a PAKE; compare with our 6-digit check. |
| [KDE/kdeconnect-kde](https://github.com/KDE/kdeconnect-kde) | none reported | 4,327 | 2027-01-01 | learn | Same, desktop side. |
| [KDE/kdeconnect-android](https://github.com/KDE/kdeconnect-android) | GPL-2.0 | 1,591 | 2027-01-01 | learn | Mature phone-desktop pairing and notification sync. Ideas only (GPL). |
| [flynn/noise](https://github.com/flynn/noise) | custom or mixed | 587 | 2026-12-18 | learn | Noise handshake patterns as a reference. |
| [yjs/yjs](https://github.com/yjs/yjs) | custom or mixed | 23,247 | 2026-12-26 | leave | Hunch syncs events, not shared documents. |
| [jedisct1/libsodium](https://github.com/jedisct1/libsodium) | custom or mixed | 14,145 | 2027-01-01 | leave | Changing the shared crypto rules would break old phones for no proven gain. |
| [peers/peerjs](https://github.com/peers/peerjs) | MIT | 13,538 | 2026-02-27 | leave | WebRTC needs extra servers. |
| [automerge/automerge](https://github.com/automerge/automerge) | MIT | 6,822 | 2026-12-28 | leave | Same. |
| [signalapp/libsignal](https://github.com/signalapp/libsignal) | AGPL-3.0 | 6,290 | 2026-12-18 | leave | AGPL and far more than needed. |
| [mcginty/snow](https://github.com/mcginty/snow) | Apache-2.0 | 1,142 | 2026-12-30 | leave | Rust only. |
| [paulmillr/noble-curves](https://github.com/paulmillr/noble-curves) | MIT | 983 | 2027-01-01 | leave | The built-in ECDH P-256 is enough. |
| [paulmillr/noble-hashes](https://github.com/paulmillr/noble-hashes) | MIT | 960 | 2026-12-18 | leave | Built-in hashing is enough. |
| [paulmillr/noble-ciphers](https://github.com/paulmillr/noble-ciphers) | MIT | 449 | 2027-01-01 | leave | Node and Android already have audited AES-GCM built in. |
| [tink-crypto/tink-java](https://github.com/tink-crypto/tink-java) | Apache-2.0 | 324 | 2026-12-17 | leave | Safe key handling, but AndroidKeyStore already covers it. |
| [RustCrypto/PAKEs](https://github.com/RustCrypto/PAKEs) | none reported | 126 | 2026-12-29 | leave | Rust only. |
| [terl/lazysodium-android](https://github.com/terl/lazysodium-android) | MPL-2.0 | 125 | 2025-05-31 | leave | Same, and updated less. |

## 5. Electron and Windows tray apps

| Project | License | Stars | Last push | Verdict | What it does better, and why that verdict |
|---|---|---:|---|---|---|
| [electron/electron](https://github.com/electron/electron) | MIT | 124,737 | 2027-01-01 | use | The desktop runtime. |
| [electron-userland/electron-builder](https://github.com/electron-userland/electron-builder) | MIT | 14,751 | 2027-01-01 | use | Already used. Its electronFuses setting is what this work turns on. |
| [alex8088/electron-vite](https://github.com/alex8088/electron-vite) | MIT | 5,657 | 2026-10-14 | use | Already the build tool. |
| [megahertz/electron-log](https://github.com/megahertz/electron-log) | MIT | 1,479 | 2026-12-28 | use | Already used. |
| [electron/fuses](https://github.com/electron/fuses) | MIT | 61 | 2026-12-16 | use | The switches that stop the shipped app being used as a plain Node. Applied through electron-builder. |
| [microsoft/PowerToys](https://github.com/microsoft/PowerToys) | MIT | 143,404 | 2027-01-01 | learn | Windows tray, hotkey and quiet-time behaviour. |
| [lively-community/lively](https://github.com/lively-community/lively) | GPL-3.0 | 20,677 | 2026-12-02 | learn | Pauses itself during full-screen apps to save battery. Ideas only (GPL). |
| [reZach/secure-electron-template](https://github.com/reZach/secure-electron-template) | MIT | 1,701 | 2026-06-30 | learn | Checklist of safe defaults; Hunch already follows the main ones. |
| [MicrosoftDocs/windows-dev-docs](https://github.com/MicrosoftDocs/windows-dev-docs) | CC-BY-4.0 | 834 | 2026-12-31 | learn | Reference for Windows notification rules. |
| [tauri-apps/tauri](https://github.com/tauri-apps/tauri) | Apache-2.0 | 114,454 | 2027-01-01 | leave | Much smaller apps, but moving means rewriting the desktop app. |
| [electron/fiddle](https://github.com/electron/fiddle) | MIT | 7,803 | 2026-12-31 | leave | Development playground. |
| [electron/forge](https://github.com/electron/forge) | MIT | 7,187 | 2026-12-23 | leave | Switching packagers gains nothing. |
| [sindresorhus/electron-store](https://github.com/sindresorhus/electron-store) | MIT | 5,036 | 2026-10-12 | leave | Our small store is under 50 lines. |
| [sindresorhus/electron-context-menu](https://github.com/sindresorhus/electron-context-menu) | MIT | 1,479 | 2026-09-20 | leave | Not needed in a tray panel. |
| [doyensec/electronegativity](https://github.com/doyensec/electronegativity) | Apache-2.0 | 1,050 | 2026-10-24 (archived) | leave | Archived. |
| [sindresorhus/get-windows](https://github.com/sindresorhus/get-windows) | MIT | 925 | 2026-10-31 | leave | A native module; Hunch reads the front window without one. |

## 6. Browser and VS Code extensions

| Project | License | Stars | Last push | Verdict | What it does better, and why that verdict |
|---|---|---:|---|---|---|
| [mozilla/web-ext](https://github.com/mozilla/web-ext) | MPL-2.0 | 3,163 | 2026-12-31 | use | Used here as a linter; needed if Firefox is ever supported. |
| [gorhill/uBlock](https://github.com/gorhill/uBlock) | GPL-3.0 | 70,722 | 2027-01-01 | learn | Careful content scripts on every page. Ideas only (GPL). |
| [refined-github/refined-github](https://github.com/refined-github/refined-github) | MIT | 32,695 | 2027-01-01 | learn | Asks for extra site access only when the person wants it. |
| [darkreader/darkreader](https://github.com/darkreader/darkreader) | MIT | 22,727 | 2027-01-01 | learn | Runs on all pages without slowing them. |
| [GoogleChrome/chrome-extensions-samples](https://github.com/GoogleChrome/chrome-extensions-samples) | Apache-2.0 | 17,949 | 2026-12-30 | learn | Reference for optional permissions. |
| [microsoft/vscode-extension-samples](https://github.com/microsoft/vscode-extension-samples) | MIT | 10,215 | 2026-12-03 | learn | Reference for status bar and testing. |
| [uBlockOrigin/uBOL-home](https://github.com/uBlockOrigin/uBOL-home) | GPL-3.0 | 4,249 | 2027-01-01 | learn | Works with few permissions in Manifest V3. Ideas only (GPL). |
| [jordwest/news-feed-eradicator](https://github.com/jordwest/news-feed-eradicator) | AGPL-3.0 | 1,533 | 2026-12-16 | learn | Gentle replacement of feeds. Ideas only (AGPL). |
| [wakatime/vscode-wakatime](https://github.com/wakatime/vscode-wakatime) | BSD-3-Clause | 1,519 | 2026-07-15 | learn | Sends heartbeats in batches. |
| [proginosko/LeechBlockNG](https://github.com/proginosko/LeechBlockNG) | MPL-2.0 | 1,119 | 2026-12-27 | learn | Flexible site time limits. |
| [wakatime/browser-wakatime](https://github.com/wakatime/browser-wakatime) | BSD-3-Clause | 489 | 2026-10-29 | learn | Lets people exclude sites. |
| [ActivityWatch/aw-watcher-vscode](https://github.com/ActivityWatch/aw-watcher-vscode) | MPL-2.0 | 286 | 2026-12-29 | learn | Very small editor tracker to compare with ours. |
| [PlasmoHQ/plasmo](https://github.com/PlasmoHQ/plasmo) | MIT | 13,375 | 2027-01-01 | leave | Same. |
| [wxt-dev/wxt](https://github.com/wxt-dev/wxt) | MIT | 10,891 | 2027-01-01 | leave | A framework is not worth it for an extension this small. |
| [gitkraken/vscode-gitlens](https://github.com/gitkraken/vscode-gitlens) | custom or mixed | 10,002 | 2027-01-01 | leave | Unrelated. |
| [crxjs/chrome-extension-tools](https://github.com/crxjs/chrome-extension-tools) | none reported | 4,190 | 2026-12-21 | leave | Same. |
| [mozilla/webextension-polyfill](https://github.com/mozilla/webextension-polyfill) | MPL-2.0 | 3,071 | 2026-07-30 (archived) | leave | Archived. |

## 7. Storing data safely on the device

| Project | License | Stars | Last push | Verdict | What it does better, and why that verdict |
|---|---|---:|---|---|---|
| [keepassxreboot/keepassxc](https://github.com/keepassxreboot/keepassxc) | custom or mixed | 31,051 | 2026-12-27 | learn | Wipes secrets from memory and stores the work factor in the file. |
| [signalapp/Signal-Android](https://github.com/signalapp/Signal-Android) | AGPL-3.0 | 29,888 | 2026-12-18 | learn | Blocks screenshots on sensitive screens. Ideas only (AGPL). |
| [bitwarden/android](https://github.com/bitwarden/android) | GPL-3.0 | 9,880 | 2027-01-01 | learn | Clear threat model writing. Ideas only (GPL). |
| [Kunzisoft/KeePassDX](https://github.com/Kunzisoft/KeePassDX) | GPL-3.0 | 8,044 | 2026-12-24 | learn | Same on Android. Ideas only (GPL). |
| [sqlcipher/sqlcipher](https://github.com/sqlcipher/sqlcipher) | BSD-3-Clause | 7,376 | 2026-12-15 | learn | Encrypts the whole database. Would close the plain-text engine database, at the cost of a native build. |
| [P-H-C/phc-winner-argon2](https://github.com/P-H-C/phc-winner-argon2) | custom or mixed | 5,423 | 2024-08-06 | learn | Better password stretching than PBKDF2 for the phone backup. Needs a shared-format change. |
| [jaraco/keyring](https://github.com/jaraco/keyring) | none reported | 1,526 | 2026-10-29 | learn | Could hold the engine token in the Windows credential store. |
| [utelle/SQLite3MultipleCiphers](https://github.com/utelle/SQLite3MultipleCiphers) | MIT | 723 | 2026-12-28 | learn | Same idea with a simpler build. |
| [sqlcipher/sqlcipher-android](https://github.com/sqlcipher/sqlcipher-android) | custom or mixed | 285 | 2026-12-15 | learn | Same for the phone's Room database. |
| [coleifer/sqlcipher3](https://github.com/coleifer/sqlcipher3) | Zlib | 130 | 2026-12-20 | learn | Python binding to try first if the engine database gets encrypted. |
| [tursodatabase/libsql](https://github.com/tursodatabase/libsql) | MIT | 17,530 | 2026-12-30 | leave | Server features Hunch does not want. |
| [benbjohnson/litestream](https://github.com/benbjohnson/litestream) | Apache-2.0 | 14,913 | 2027-01-01 | leave | Server replication, not needed. |
| [tink-crypto/tink](https://github.com/tink-crypto/tink) | Apache-2.0 | 13,517 | 2024-04-17 (archived) | leave | This repository is archived; development moved to per-language ones. |
| [WiseLibs/better-sqlite3](https://github.com/WiseLibs/better-sqlite3) | MIT | 7,580 | 2026-11-14 | leave | The desktop does not need its own database. |
| [ranisalt/node-argon2](https://github.com/ranisalt/node-argon2) | MIT | 2,197 | 2026-12-28 | leave | The desktop does not read that backup. |
| [jaredrummler/Cyanea](https://github.com/jaredrummler/Cyanea) | Apache-2.0 | 1,439 | 2026-05-09 (archived) | leave | Archived theme library. |
| [atom/node-keytar](https://github.com/atom/node-keytar) | MIT | 1,424 | 2022-12-12 (archived) | leave | Archived. Electron safeStorage is used instead. |
| [hrantzsch/keychain](https://github.com/hrantzsch/keychain) | MIT | 198 | 2026-07-03 | leave | Same. |
| [osipxd/encrypted-datastore](https://github.com/osipxd/encrypted-datastore) | MIT | 195 | 2026-12-18 | leave | Our KeyStore wrapper already does the job. |

## 8. Tests, screenshots and accessibility

| Project | License | Stars | Last push | Verdict | What it does better, and why that verdict |
|---|---|---:|---|---|---|
| [Kotlin/kotlinx.coroutines](https://github.com/Kotlin/kotlinx.coroutines) | Apache-2.0 | 13,842 | 2026-12-23 | use | Already used by the phone app. |
| [HypothesisWorks/hypothesis](https://github.com/HypothesisWorks/hypothesis) | custom or mixed | 9,501 | 2026-12-31 | use | Comes with Schemathesis for the engine fuzz run. |
| [robolectric/robolectric](https://github.com/robolectric/robolectric) | custom or mixed | 6,137 | 2027-01-01 | use | Android unit tests without a device. |
| [schemathesis/schemathesis](https://github.com/schemathesis/schemathesis) | MIT | 3,964 | 2027-01-01 | use | Fuzzes every engine address from its own API description. Run in this work. |
| [microsoft/playwright](https://github.com/microsoft/playwright) | Apache-2.0 | 104,125 | 2027-01-01 | learn | Could click through the Electron app in CI. |
| [square/leakcanary](https://github.com/square/leakcanary) | Apache-2.0 | 30,023 | 2026-12-18 | learn | Worth adding to debug builds to check the always-on services for leaks. |
| [android/compose-samples](https://github.com/android/compose-samples) | Apache-2.0 | 23,624 | 2026-12-21 | learn | Reference layouts. |
| [testing-library/react-testing-library](https://github.com/testing-library/react-testing-library) | MIT | 19,719 | 2026-08-27 | learn | Component tests for the panel. |
| [mobile-dev-inc/Maestro](https://github.com/mobile-dev-inc/Maestro) | Apache-2.0 | 16,921 | 2027-01-01 | learn | Short phone end-to-end scripts. |
| [dequelabs/axe-core](https://github.com/dequelabs/axe-core) | MPL-2.0 | 8,109 | 2027-01-01 | learn | Automatic accessibility checks for the panel. |
| [mockk/mockk](https://github.com/mockk/mockk) | Apache-2.0 | 5,768 | 2026-12-31 | learn | Only if hand-written fakes become painful. |
| [dubzzz/fast-check](https://github.com/dubzzz/fast-check) | MIT | 5,528 | 2027-01-01 | learn | Random tests for the message parsers on the desktop. |
| [stryker-mutator/stryker-js](https://github.com/stryker-mutator/stryker-js) | Apache-2.0 | 3,584 | 2026-12-31 | learn | Same for TypeScript. |
| [cashapp/turbine](https://github.com/cashapp/turbine) | Apache-2.0 | 2,868 | 2026-12-15 | learn | Makes Flow tests shorter. |
| [cashapp/paparazzi](https://github.com/cashapp/paparazzi) | Apache-2.0 | 2,663 | 2027-01-01 | learn | Same, without Robolectric. |
| [boxed/mutmut](https://github.com/boxed/mutmut) | BSD-3-Clause | 1,679 | 2027-01-01 | learn | Shows which engine tests would not notice a bug. |
| [takahirom/roborazzi](https://github.com/takahirom/roborazzi) | Apache-2.0 | 1,121 | 2027-01-01 | learn | Screenshot tests on the JVM. Good next step for widgets and sheets. |
| [microsoft/accessibility-insights-web](https://github.com/microsoft/accessibility-insights-web) | MIT | 964 | 2027-01-01 | learn | Manual accessibility pass for the panel. |
| [dequelabs/axe-core-npm](https://github.com/dequelabs/axe-core-npm) | MPL-2.0 | 751 | 2027-01-01 | learn | The test adapters for it. |
| [google/Accessibility-Test-Framework-for-Android](https://github.com/google/Accessibility-Test-Framework-for-Android) | Apache-2.0 | 533 | 2024-04-03 | learn | Accessibility checks for phone screens; updated rarely. |
| [vitest-dev/vitest](https://github.com/vitest-dev/vitest) | MIT | 17,712 | 2027-01-01 | leave | node:test is already enough. |
| [pa11y/pa11y](https://github.com/pa11y/pa11y) | LGPL-3.0 | 4,623 | 2026-12-26 | leave | axe-core covers it. |

## 9. Builds, signing, updates and releases

| Project | License | Stars | Last push | Verdict | What it does better, and why that verdict |
|---|---|---:|---|---|---|
| [aquasecurity/trivy](https://github.com/aquasecurity/trivy) | Apache-2.0 | 41,546 | 2027-01-01 | use | Used here. |
| [gitleaks/gitleaks](https://github.com/gitleaks/gitleaks) | MIT | 32,312 | 2026-12-09 | use | Used here. |
| [semgrep/semgrep](https://github.com/semgrep/semgrep) | LGPL-2.1 | 18,636 | 2027-01-01 | use | Used here. |
| [pyinstaller/pyinstaller](https://github.com/pyinstaller/pyinstaller) | custom or mixed | 13,176 | 2026-12-29 | use | Already packages the engine. |
| [google/osv-scanner](https://github.com/google/osv-scanner) | Apache-2.0 | 12,498 | 2026-12-31 | use | Used here. |
| [zizmorcore/zizmor](https://github.com/zizmorcore/zizmor) | MIT | 7,414 | 2026-12-29 | use | Used here to check workflows. |
| [ossf/scorecard](https://github.com/ossf/scorecard) | Apache-2.0 | 5,986 | 2027-01-01 | use | Used here to score the repository. |
| [rhysd/actionlint](https://github.com/rhysd/actionlint) | MIT | 4,523 | 2026-07-16 | use | Used here. |
| [suzuki-shunsuke/pinact](https://github.com/suzuki-shunsuke/pinact) | MIT | 1,285 | 2026-12-26 | use | The idea used here: pin every action to a commit. |
| [anchore/syft](https://github.com/anchore/syft) | Apache-2.0 | 10,162 | 2027-01-01 | learn | Lists everything inside a release. |
| [sigstore/cosign](https://github.com/sigstore/cosign) | Apache-2.0 | 6,587 | 2026-12-29 | learn | Free signatures for release files. |
| [step-security/harden-runner](https://github.com/step-security/harden-runner) | Apache-2.0 | 1,330 | 2026-12-18 | learn | Watches network traffic of release jobs. Third-party service, so your call. |
| [cdxgen/cdxgen](https://github.com/cdxgen/cdxgen) | Apache-2.0 | 1,169 | 2027-01-01 | learn | Same. |
| [actions/attest-build-provenance](https://github.com/actions/attest-build-provenance) | MIT | 1,068 | 2026-08-21 | learn | Proves a release file came from this workflow. Free for public repos; the best cheap next step for unsigned installers. |
| [renovatebot/renovate](https://github.com/renovatebot/renovate) | AGPL-3.0 | 23,698 | 2027-01-01 | leave | Dependabot already does this. |
| [Nuitka/Nuitka](https://github.com/Nuitka/Nuitka) | AGPL-3.0 | 15,310 | 2027-01-01 | leave | Switching compilers gains nothing; AGPL. |
| [orhun/git-cliff](https://github.com/orhun/git-cliff) | Apache-2.0 | 12,535 | 2026-12-05 | leave | Changelog is written by hand and short. |
| [googleapis/release-please](https://github.com/googleapis/release-please) | Apache-2.0 | 7,931 | 2026-12-30 | leave | The release script works. |
| [REAndroid/APKEditor](https://github.com/REAndroid/APKEditor) | Apache-2.0 | 2,509 | 2026-11-24 | leave | Not needed. |
| [slsa-framework/slsa-github-generator](https://github.com/slsa-framework/slsa-github-generator) | Apache-2.0 | 608 | 2026-12-02 (archived) | leave | Archived. |
| [step-security/secure-repo](https://github.com/step-security/secure-repo) | AGPL-3.0 | 337 | 2026-12-24 | leave | AGPL and a hosted helper. |
| [obfusk/apksigcopier](https://github.com/obfusk/apksigcopier) | GPL-3.0 | 256 | 2025-01-11 (archived) | leave | Archived; GPL. |

## 10. Design, widgets and charts

| Project | License | Stars | Last push | Verdict | What it does better, and why that verdict |
|---|---|---:|---|---|---|
| [shadcn-ui/ui](https://github.com/shadcn-ui/ui) | MIT | 132,235 | 2027-01-01 | learn | Accessible component patterns. |
| [lucide-icons/lucide](https://github.com/lucide-icons/lucide) | custom or mixed | 26,935 | 2026-12-31 | learn | Consistent icons. |
| [android/nowinandroid](https://github.com/android/nowinandroid) | Apache-2.0 | 22,264 | 2026-12-26 | learn | Reference structure and tests. |
| [radix-ui/primitives](https://github.com/radix-ui/primitives) | MIT | 20,004 | 2026-12-28 | learn | Accessible controls. |
| [leeoniya/uPlot](https://github.com/leeoniya/uPlot) | MIT | 10,784 | 2027-01-01 | learn | The small choice if a real chart is needed. |
| [patrykandpatrick/vico](https://github.com/patrykandpatrick/vico) | Apache-2.0 | 3,220 | 2026-12-30 | learn | Good Compose charts if the simple drawings grow. |
| [android/platform-samples](https://github.com/android/platform-samples) | Apache-2.0 | 1,773 | 2026-12-11 | learn | Reference for widgets and notifications. |
| [w3c/wcag](https://github.com/w3c/wcag) | custom or mixed | 1,555 | 2026-12-31 | learn | The accessibility rules to test against. |
| [chartjs/Chart.js](https://github.com/chartjs/Chart.js) | MIT | 67,936 | 2027-01-01 | leave | Not needed. |
| [PhilJay/MPAndroidChart](https://github.com/PhilJay/MPAndroidChart) | Apache-2.0 | 38,176 | 2026-10-09 | leave | View-based, not Compose. |
| [motiondivision/motion](https://github.com/motiondivision/motion) | MIT | 38,062 | 2027-01-01 | leave | CSS is enough. |
| [airbnb/lottie-android](https://github.com/airbnb/lottie-android) | Apache-2.0 | 35,823 | 2026-02-15 | leave | Adds size for animation only. |
| [recharts/recharts](https://github.com/recharts/recharts) | MIT | 28,002 | 2027-01-01 | leave | Our few charts are under 50 lines each. |
| [airbnb/visx](https://github.com/airbnb/visx) | MIT | 21,159 | 2026-06-22 | leave | Not needed. |
| [JetBrains/compose-multiplatform](https://github.com/JetBrains/compose-multiplatform) | Apache-2.0 | 19,559 | 2026-12-28 | leave | Would mean rewriting the desktop app. |
| [material-components/material-components-android](https://github.com/material-components/material-components-android) | Apache-2.0 | 17,522 | 2026-12-28 | leave | The app is Compose. |
| [Kyant0/AndroidLiquidGlass](https://github.com/Kyant0/AndroidLiquidGlass) | Apache-2.0 | 5,438 | 2026-12-12 | leave | Visual effect only, costs battery. |
| [android/user-interface-samples](https://github.com/android/user-interface-samples) | Apache-2.0 | 4,591 | 2025-07-11 (archived) | leave | Archived. |
| [chrisbanes/haze](https://github.com/chrisbanes/haze) | Apache-2.0 | 2,782 | 2026-12-31 | leave | Same. |
| [ehsannarmani/ComposeCharts](https://github.com/ehsannarmani/ComposeCharts) | Apache-2.0 | 928 | 2026-07-30 | leave | Smaller than Vico. |
| [KoalaPlot/koalaplot-core](https://github.com/KoalaPlot/koalaplot-core) | MIT | 793 | 2026-12-07 | leave | Same. |
