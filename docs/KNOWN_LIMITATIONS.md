# Known limitations

Hunch is a public beta. These are the gaps that matter most.

## Learning

- **Nudge suggestions learn slowly.** One is offered at most every 20 minutes of a focus session on the laptop, and it learns only from your answers.
- **Phone and laptop share counts, not models.** When paired, phone pickups and alerts count in the laptop's focus forecast. The phone's own learning about alerts stays on the phone.
- **The laptop forecast needs about two hours of recorded focus** before it counts as personal. Until then it uses fixed starting weights.
- **No accuracy study has been done with real users.** The tests check the maths and use simulated people.

## Security

- Programs that run as the same Windows user can read the local token in `~/.dhyan/endpoint.json` and talk to the engine. If you start the engine by hand, set `TWIN_TOKEN` yourself. Without it the engine makes a random one and no client can connect.
- The pairing protocol and sync encryption have not had an independent security audit.
- The desktop app trusts updates from this repository's GitHub releases. The installer is not code-signed, so someone who could publish a release could push code to every installed copy.
- Any program running as you can read Hunch's local databases. They are not encrypted.
- The browser and VS Code extensions send their token to whatever is listening on the local port. While Hunch is closed, another program or another user of the same computer could listen there. That one token also opens the whole engine.
- The engine does not limit the size of a request. A local program with the token could use up memory.
- Any app on the phone can use Share to add text to the desk queue on your laptop. The queue keeps the latest 200 items.
- The phone backup is protected by your passphrase with 210,000 rounds of PBKDF2, fewer than OWASP now suggests, and the file does not record the number.
- Phone screens can be screenshotted and appear in the recent apps list.
- The QR scanner runs inside Google Play services, which has its own data practices. Hunch removes the scanner library's statistics uploader from the app.
- A web page can ask VS Code to open a `vscode://` link to the extension. VS Code asks you first, and the extension replaces the values within seconds.
- The hosted relay limits each address but has no overall cap on connections.

## Dependencies with known advisories

- `pillow` (installed with `lifelines`, through `matplotlib`) has an advisory with no fixed version yet. The engine never calls it and the packaged engine leaves `matplotlib` out.
- Build-only tools of the desktop app and the VS Code extension still report `minimatch` and similar advisories that need breaking upgrades. They do not ship to users.

## Alerts on Android

- Hunch hides an alert with Android's snooze. Android cannot cancel a snooze, so "Show now" snoozes it again for a moment and the alert returns a second or two later.
- If you uninstall Hunch during a session, held alerts come back when their snooze ends.
- The feed timer counts time in an app. It does not read the screen or count swipes.
- An alert whose kind Hunch does not know gets no estimate and is shown, except in a focus session you started.

## Written and tested, but not connected to the app

Walk-away detection on the phone. It needs the step sensor permission and has not been tried on real hardware.

Flip to focus, the earbuds prompt and the quick pickup check are off until you turn them on in Settings. Their sensor behaviour has not been checked on real phones.

## Platforms

- Windows 10 and 11, and Android 8 or later. The phone app has been checked on an Android 14 emulator and with unit tests. Other versions and phone brands need testing. The macOS build is checked on GitHub's Mac machines, not yet on a personal Mac, and no macOS or Linux build is published yet. iOS does not allow an app to read other apps' notifications.
- The Windows installer is not code-signed, so SmartScreen shows a warning. Check downloads against `SHA256SUMS.txt`.
- The Mac app is signed ad hoc, not with an Apple Developer certificate: Gatekeeper blocks the first launch, it cannot update itself, and macOS may not show its notifications.
- The Android app is installed as an APK. Google Play restricts the Accessibility access that the app blocker and the feed timer use.
- "Delete everything on this phone" clears the phone only. The laptop keeps its own data.
