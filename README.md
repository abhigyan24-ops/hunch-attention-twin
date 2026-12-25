# Hunch

**Hunch decides whether a notification can wait.** It estimates how much focus an alert would cost you right now, compares that with the cost of missing it, and then shows it, delays it, or saves it for a digest.

[Website](https://abhigyan24-ops.github.io/hunch-attention-twin/) · [Releases](https://github.com/abhigyan24-ops/hunch-attention-twin/releases) · [How it works](docs/ARCHITECTURE.md) · [Known limitations](docs/KNOWN_LIMITATIONS.md)

Hunch is a student project in public beta. It was designed and directed by one person and written with AI coding agents. It is unrelated to other products named Hunch.

## What is in this repository

| Folder | What it is |
| :--- | :--- |
| `phone/` | Android app (Kotlin, Jetpack Compose, Room). Reads notification metadata and makes the decision. |
| `laptop/` | Windows app (Electron, React, TypeScript). Tracks focus sessions and shows insights. |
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

- No accounts, no telemetry. Data stays in databases on your own devices.
- The phone and laptop sync through a relay with end-to-end encryption. The relay only sees encrypted messages.
- The optional assistant is the one exception. If you add your own Groq or Gemini key, its messages go to that provider after secrets, emails and links are redacted. It can also use a local Ollama model.

The full list is in [PRIVACY.md](docs/PRIVACY.md).

## Run it

You need Python 3.10 or 3.11, Node.js 22, and Android Studio for the phone app.

```bash
# Engine, from the repository root
python -m venv .venv
.venv\Scripts\activate            # macOS or Linux: source .venv/bin/activate
pip install -r engine/requirements.lock.txt
python -m uvicorn engine.twin.api.app:app --host 127.0.0.1 --port 8765
```

```bash
# Windows app. It starts the engine itself if Python is on your PATH.
cd laptop
npm ci
npm run dev
```

```bash
# Phone app
cd phone
./gradlew assembleDebug
```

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
