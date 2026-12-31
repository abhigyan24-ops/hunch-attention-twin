# Contributing to Hunch

Thank you for helping, and welcome, including if this is your first pull request anywhere. Hunch sits next to very personal activity, so a few privacy rules apply to every change.

**What to expect.** One person maintains Hunch part time. Expect a reply on issues and pull requests within a few days; if a week passes, add a comment as a reminder.

**You don't have to write code.** Testing on your phone or Mac, checking accessibility, translating, fixing docs and reporting bugs all count, and everyone who helps is listed in [CONTRIBUTORS.md](CONTRIBUTORS.md). The [roadmap](ROADMAP.md) shows where help matters most.

---

## The Privacy Contract (Non-Negotiable)

1. **Zero Telemetry:** No analytics, telemetry pings, crash reporters, or background phone-home mechanisms.
2. **Zero Content Collection:** Never capture, log, parse, or transmit keystrokes, message bodies, notification text, document content, file names, file paths, git branch names, commit messages, terminal command strings, or screen pixels. Only counts, durations, categories, and salted cryptographic hashes are permitted.
3. **Strict Network Isolation:** Data flows only between `localhost`, the user's cryptographically paired personal devices, and an optional end-to-end encrypted relay or user-configured LLM provider.
4. **Enforced Gate Sanitization:** All outbound events must be filtered through `PrivacyGate.sanitize`. No secondary or unvalidated bypass paths are permitted.
5. **Contract Enforcement:** Modifications to `PrivacyGate`, schemas in `contracts/`, or documented privacy guarantees require maintainer review and must pass automated CI drift tests.

---

## Your first pull request

1. Fork the repository and clone your fork.
2. Create a branch from `main`.
3. Make the change and run the tests for that part (below).
4. Commit with `git commit -s`. The `-s` adds the sign-off line that CI checks for.
5. Push to your fork and open a pull request.

---

## Project Structure

| Directory | Component | Language / Framework |
|---|---|---|
| `phone/` | Android Smartphone App | Kotlin, Jetpack Compose, Room DB, WorkManager |
| `laptop/` | Desktop Workstation App | Electron, TypeScript, React |
| `engine/` | Local learning engine | Python, FastAPI, NumPy, SciPy |
| `vscode-ext/` | VS Code Attention Companion | TypeScript, VS Code API |
| `browser-ext/` | Chrome and Edge extension | JavaScript, Manifest V3 |
| `relay/` | Encrypted In-Memory Pairing Relay | Node.js, TypeScript, WebSocket |
| `contracts/` | Protocol Schemas & Test Vectors | JSON Schema, Markdown |
| `tools/` | Conformance, Purity & Drift Checkers | Node.js, Python |

---

## Local Development & Testing

```bash
# Root contract & tool checks (the laptop tests also need these packages)
npm ci
npm test
npm run check:contracts
node tools/rename-guard.mjs

# Laptop Desktop App
cd laptop
npm ci
npm run typecheck
npm test

# VS Code Extension
cd ../vscode-ext
npm ci
npm run lint
npm run test:unit

# Engine, from the repository root
cd ..
python -m venv .venv
# Windows: .venv\Scripts\activate   macOS or Linux: source .venv/bin/activate
pip install -r engine/requirements.lock.txt
python -m pytest engine/tests -q

# Phone app
cd phone
./gradlew testDebugUnitTest
```

---

You need Node.js 22, Python 3.11, and JDK 17 or newer with the Android SDK for the phone app. You only need the tools for the part you change.

To see the phone app hold an alert without a second app, start a session and post one from a terminal:

```bash
adb shell cmd notification post -t Shop test1 "Big sale today"
```

---

## Good First Tasks

Open tasks are listed under [good first issue](https://github.com/abhigyan24-ops/hunch-attention-twin/contribute). Each one says which files to open and how to check your change. Comment on the issue before you start, so two people do not do the same work.

Small fixes like these do not need a design discussion first. Questions are welcome in [Discussions](https://github.com/abhigyan24-ops/hunch-attention-twin/discussions).

---

## Contribution Workflow

1. **Open an Issue First:** For non-trivial additions or behavioral changes, discuss the proposed design before submitting a PR.
2. **Branch from `main`:** Keep pull requests focused and atomic.
3. **Add Tests:** Maintain unit, purity, and contract tests for all modified components.
4. **Sign Off Your Commits (DCO):** All commits must include a `Signed-off-by:` trailer (`git commit -s`) certifying adherence to the [Developer Certificate of Origin](https://developercertificate.org/).
5. **AI-Assisted Contributions:** Contributors are welcome to use AI tools, but are solely responsible for verifying the accuracy, licensing, and security of all generated code.

---

## Reporting Issues & Conduct
- Report security issues following [SECURITY.md](SECURITY.md).
- Follow the [Code of Conduct](CODE_OF_CONDUCT.md).
