# Building and deploying Hunch

To run Hunch from source, see the [README](../README.md#run-it-from-source). Paths below are relative to the repository root.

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

**macOS app.** Run the same engine and extension steps on a Mac, after `brew install libomp` (the learning library needs it; on an Intel Mac also set `OPENSSL_STATIC=1` and `OPENSSL_DIR="$(brew --prefix openssl@3)"` while installing the Python packages), then `npm run dist:mac` in `laptop/`. The `.dmg` and `.zip` land in `laptop/dist-installer/`, built for the kind of Mac you ran it on. The [Mac app workflow](../.github/workflows/mac.yml) builds both Apple Silicon and Intel.

**Android APK.** Set the four `ANDROID_*` signing variables from [.env.example](../.env.example), then run `./gradlew assembleRelease` in `phone/`. The APK is in `phone/app/build/outputs/apk/release/`. Without the variables it is unsigned and will not install. Keep the keystore safe and out of git: updates must be signed with the same key.

**Browser extension.** No build step. Load `browser-ext/` unpacked, or use the zip from a release.

## Deploy

Only two parts are hosted: the relay and the website. Everything else is installed on your own devices.

### Relay

The phone and laptop need a relay they can both reach over `wss://`. The desktop app already points at a hosted one, so you only need this to run your own.

The hosted relay runs on Cloudflare's free plan. [relay-worker/README.md](../relay-worker/README.md) deploys your own copy.

The other option is `relay/`, a long-running Node.js WebSocket server that keeps pairing rooms in memory, so run **exactly one instance** on a host that allows that.

**Vercel is not suitable** for it. Vercel Functions can accept WebSockets, but the phone and laptop could reach different instances that share no memory, and connections end at the function time limit.

On Render, Railway or a similar host, deploy the whole repository (the relay reads schemas from `contracts/`):

| Setting | Value |
| :--- | :--- |
| Root directory | repository root |
| Build command | `npm --prefix relay ci --omit=dev` |
| Start command | `node relay/server.js` |
| Health check path | `/healthz` |
| Instances | 1 |

The host provides `PORT` and TLS. Then enter `wss://<your-host>/ws` as the relay address in the Windows app (Connect tab) and in the phone app (Settings). Deploying to Render or Railway has not been tried. Restarting the relay clears its rooms, and behind a host's proxy all users share one pairing rate limit.

For AWS, [relay/aws/README.md](../relay/aws/README.md) sets it up with one command. For your own Linux server with Caddy and systemd, see [relay/README.md](../relay/README.md).

### Website

`docs/` is published to GitHub Pages when changes to it reach `main`.

### Publishing a release

Follow [RELEASING.md](RELEASING.md). Pushing a `v*.*.*` tag builds every artifact and creates a **draft** GitHub release. Set the version everywhere first with `node tools/set-version.mjs <version>`; the workflow refuses a tag that disagrees.
