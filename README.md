# Hunch

**Your phone shouldn't get to decide when you stop concentrating.** Hunch estimates what a notification would cost your focus, compares that with the cost of missing it, and then shows it, delays it, or saves it for a digest. It runs on your own Android phone and your Windows or Mac computer.

[![Tests](https://github.com/abhigyan24-ops/hunch-attention-twin/actions/workflows/tests.yml/badge.svg)](https://github.com/abhigyan24-ops/hunch-attention-twin/actions/workflows/tests.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Good first issues](https://img.shields.io/github/issues/abhigyan24-ops/hunch-attention-twin/good%20first%20issue?label=good%20first%20issues)](https://github.com/abhigyan24-ops/hunch-attention-twin/contribute)

![The Hunch desktop app: picking a mode, running a focus session, and searching actions with Ctrl+K](docs/assets/hunch-demo.gif)

<sub>Desktop app from the current source, shown with sample data. [Watch the full video](https://abhigyan24-ops.github.io/hunch-attention-twin/assets/hunch-demo.mp4).</sub>

[Website](https://abhigyan24-ops.github.io/hunch-attention-twin/) · [Releases](https://github.com/abhigyan24-ops/hunch-attention-twin/releases) · [User guide](docs/USER_GUIDE.md) · [How it works](docs/ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md) · [Discussions](https://github.com/abhigyan24-ops/hunch-attention-twin/discussions)

## Why not just use Do Not Disturb?

Do Not Disturb and focus modes follow lists you set up: an app is allowed or it isn't. Hunch weighs each alert against what you are doing now, so the same message can wait during deep work and arrive at once during a break.

## What it does

- **Judges each alert.** Calls, alarms, one-time passwords and your VIP contacts always get through.
- **Learns on your devices.** No accounts, no telemetry, and notification text is never recorded.
- **Runs focus sessions** with modes, a daily goal, session history and a weekly report.
- **Pairs phone and computer by QR code**, with end-to-end encryption.
- **Watches for drift** through a VS Code extension and a Chrome and Edge extension that report counts and categories, never content.

> **Status: public beta.** The newest published build, [1.0.0-beta.1](https://github.com/abhigyan24-ops/hunch-attention-twin/releases/tag/v1.0.0-beta.1), is much older than the source. To get what is shown above, [run it from source](#run-it-from-source). Read the [known limitations](docs/KNOWN_LIMITATIONS.md) first.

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

## What is in this repository

| Folder | What it is |
| :--- | :--- |
| `phone/` | Android app (Kotlin, Jetpack Compose, Room). Reads notification metadata and makes the decision. |
| `laptop/` | Windows and macOS app (Electron, React, TypeScript). Tracks focus sessions and shows insights. |
| `engine/` | Local Python service (FastAPI, SQLite). Learns how long your focus usually lasts. |
| `vscode-ext/` | VS Code extension. Reports coding activity counts and helps you resume after a break. |
| `browser-ext/` | Chrome and Edge extension. Shows a notice on Shorts and feeds, supports study mode, parks tabs. |
| `relay/`, `contracts/` | WebSocket relay and the message schemas shared by the phone and laptop. |

## Tests

```bash
python -m pytest engine/tests                  # engine
npm ci && npm test                             # schemas, contracts and browser extension
cd laptop && npm ci && npm test                # Windows app (run the line above first)
cd vscode-ext && npm ci && npm run test:unit   # VS Code extension
cd phone && ./gradlew testDebugUnitTest        # phone app
```

These suites run on every push through [GitHub Actions](.github/workflows/tests.yml).

## Questions

**Does my data leave my devices?** No accounts and no telemetry. Phone and computer sync through a relay that only sees encrypted messages. See [PRIVACY.md](docs/PRIVACY.md).

**Is there an iPhone app?** No. iOS does not let an app read other apps' notifications.

**Has it been proven to work?** Not with real users yet. The maths is tested and uses simulated people. See the [known limitations](docs/KNOWN_LIMITATIONS.md) and the [roadmap](ROADMAP.md).

## Build and deploy

Installers, the APK, hosting your own relay and publishing a release are covered in [docs/BUILDING.md](docs/BUILDING.md).

## Contributing

You don't need to know the whole project. Each part builds and tests on its own, and [good first issues](https://github.com/abhigyan24-ops/hunch-attention-twin/contribute) say which file to open and how to check your change. Testing on a phone or Mac we don't have is just as useful as code. Start with [CONTRIBUTING.md](CONTRIBUTING.md), or ask in [Discussions](https://github.com/abhigyan24-ops/hunch-attention-twin/discussions).

If Hunch is useful or interesting to you, a star helps other people find it.

## About

Hunch is a student project. It was designed and directed by one person and written with AI coding agents. It is unrelated to other products named Hunch.

Some package names and settings still say `dhyan`, the project's first name. They are kept so existing installs can update. Hunch is meant for your own devices. Do not use it to monitor anyone else.

Licensed under [Apache-2.0](LICENSE).
