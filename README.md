# Hunch

**Hunch decides whether a notification can wait.** It estimates how much focus an alert would cost you right now, compares that with the cost of missing it, and then shows it, delays it, or saves it for a digest.

[Website](https://abhigyan24-ops.github.io/hunch-attention-twin/) · [Releases](https://github.com/abhigyan24-ops/hunch-attention-twin/releases) · [User guide](docs/USER_GUIDE.md) · [How it works](docs/ARCHITECTURE.md) · [Known limitations](docs/KNOWN_LIMITATIONS.md)

Hunch is a student project in public beta. It was designed and directed by one person and written with AI coding agents. It is unrelated to other products named Hunch.

## What is in this repository

| Folder | What it is |
| :--- | :--- |
| `phone/` | Android app (Kotlin, Jetpack Compose, Room). Reads notification metadata and makes the decision. |
| `laptop/` | Windows and macOS app (Electron, React, TypeScript). Tracks focus sessions and shows insights. |
| `engine/` | Local Python service (FastAPI, SQLite). Learns how long your focus usually lasts. |
| `vscode-ext/` | VS Code extension. Reports coding activity counts and helps you resume after a break. |
| `browser-ext/` | Chrome and Edge extension. Shows a notice on Shorts and feeds, supports study mode, parks tabs. |
| `relay/`, `contracts/` | WebSocket relay and the message schemas shared by the phone and laptop. |

## How a decision is made

1. **Safety first.** Calls, alarms, one-time passwords, emergency words and VIP contacts are always shown. If anything fails or the model is not ready, the notification is shown.
2. **Estimate the cost.** The phone keeps running statistics of how often you pick it up after each kind of alert, where you go next and how long you take to return. It simulates "shown" and "held" from those statistics to estimate the minutes lost in each case.
3. **Pick the cheapest action.** Allow, delay, digest and silent each get a cost in focus minutes, including the harm of a late or missed alert. The lowest cost wins. The formulas are in [DECISION_POLICY.md](docs/DECISION_POLICY.md).

Separately, the laptop engine turns window and idle events into focus streaks and trains a small discrete-time survival model: a logistic regression that asks "will focus end in the next five minutes?". Multiplying those answers gives a forecast of how long the current streak will last. A streak that ended in a normal break counts as censored, not as a distraction.

## Privacy at a Glance

| Recorded | Never recorded |
| :--- | :--- |
| App category, notification category, hashed sender | Notification text, titles, contacts, location |
| Edit counts, saves, error counts | Source code, typed keys, terminal commands |
| Screen state, unlocks, idle time | Screenshots, window contents |

- No accounts, no telemetry. Data stays in databases on your own devices. The apps contact GitHub to check for updates.
- The phone and laptop sync through a relay with end-to-end encryption. The relay only sees encrypted messages.
- The code for an optional Groq, Gemini or Ollama assistant is in the repository, but no screen in the app turns it on.

The full list is in [PRIVACY.md](docs/PRIVACY.md).

## Run it from source

You need Python 3.11, Node.js 22, and for the phone app Android Studio (JDK 17 or newer). Settings are optional and listed in [.env.example](.env.example).

```bash
git clone https://github.com/abhigyan24-ops/hunch-attention-twin.git
cd hunch-attention-twin
python -m venv .venv
.venv\Scripts\activate            # macOS or Linux: source .venv/bin/activate
pip install -r engine/requirements.lock.txt
```

```bash
# Desktop app (Windows or macOS). It starts the engine itself, using .venv if it exists.
cd laptop
npm ci
npm run dev
```

```bash
# Phone app, installed on a connected phone or emulator
cd phone
./gradlew installDebug
```

To run the engine without the Windows app, set `TWIN_TOKEN` and then run `python -m uvicorn engine.twin.api.app:app --host 127.0.0.1 --port 8765`.

## Build for release

**Windows installer.** Run these on Windows, in this order, with the virtual environment active. The installer bundles the engine and the VS Code extension, so build those first.

```powershell
cd engine
pyinstaller dhyan-engine.spec --noconfirm
cd ..\vscode-ext
npm ci
npm run compile
npm run package -- --out dhyan.vsix --skip-license
cd ..\laptop
npm ci
npm run dist:win                   # writes laptop/dist-installer/Hunch-Setup-<version>.exe
```

**macOS app.** Run the same engine and extension steps on a Mac, after `brew install libomp` (the learning library needs it; on an Intel Mac also set `OPENSSL_STATIC=1` and `OPENSSL_DIR="$(brew --prefix openssl@3)"` while installing the Python packages), then `npm run dist:mac` in `laptop/`. The `.dmg` and `.zip` land in `laptop/dist-installer/`, built for the kind of Mac you ran it on. The [Mac app workflow](.github/workflows/mac.yml) builds both Apple Silicon and Intel.

**Android APK.** Set the four `ANDROID_*` signing variables from [.env.example](.env.example), then run `./gradlew assembleRelease` in `phone/`. The APK is in `phone/app/build/outputs/apk/release/`. Without the variables it is unsigned and will not install. Keep the keystore safe and out of git: updates must be signed with the same key.

**Browser extension.** No build step. Load `browser-ext/` unpacked, or use the zip from a release.

## Deploy

Only two parts are hosted: the relay and the website. Everything else is installed on your own devices.

### Relay

The phone and laptop need a relay they can both reach over `wss://`. It is a long-running Node.js WebSocket server that keeps pairing rooms in memory, so run **exactly one instance** on a host that allows that.

**Vercel is not suitable.** Vercel Functions can accept WebSockets, but the phone and laptop could reach different instances that share no memory, and connections end at the function time limit.

On Render, Railway or a similar host, deploy the whole repository (the relay reads schemas from `contracts/`):

| Setting | Value |
| :--- | :--- |
| Root directory | repository root |
| Build command | `npm --prefix relay ci --omit=dev` |
| Start command | `node relay/server.js` |
| Health check path | `/healthz` |
| Instances | 1 |

The host provides `PORT` and TLS. Then enter `wss://<your-host>/ws` as the relay address in the Windows app (Connect tab) and in the phone app (Settings). Hosted deployment has not been tried yet. Restarting the relay clears its rooms, and behind a host's proxy all users share one pairing rate limit.

For AWS, [relay/aws/README.md](relay/aws/README.md) sets it up with one command. For your own Linux server with Caddy and systemd, see [relay/README.md](relay/README.md).

### Website

`docs/` is published to GitHub Pages when changes to it reach `main`.

### Publishing a release

Follow [RELEASING.md](docs/RELEASING.md). Pushing a `v*.*.*` tag builds every artifact and creates a **draft** GitHub release. Set the version everywhere first with `node tools/set-version.mjs <version>`; the workflow refuses a tag that disagrees.

## Tests

```bash
python -m pytest engine/tests                  # engine
npm ci && npm test                             # schemas, contracts and browser extension
cd laptop && npm ci && npm test                # Windows app (run the line above first)
cd vscode-ext && npm ci && npm run test:unit   # VS Code extension
cd phone && ./gradlew testDebugUnitTest        # phone app
```

These suites run on every push through [GitHub Actions](.github/workflows/tests.yml).

## Notes

- Some package names and settings still say `dhyan`, the project's first name. They are kept so existing installs can update.
- Hunch is meant for your own devices. Do not use it to monitor anyone else.

## Contributing

Bug reports, tests on other phones and small fixes are all useful. Start with [CONTRIBUTING.md](CONTRIBUTING.md), which lists setup steps and first tasks. For questions, open a [discussion](https://github.com/abhigyan24-ops/hunch-attention-twin/discussions).

Licensed under [Apache-2.0](LICENSE).
