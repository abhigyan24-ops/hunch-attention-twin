# Known limitations

Hunch is a public beta. These are the gaps that matter most.

## Learning

- **Nudge selection is not learned yet.** A contextual bandit (LinUCB) is implemented and tested in `engine/twin/ml_model.py`, but nothing in the apps rewards it, so its suggestion is only a default.
- **The phone and laptop learn separately.** The phone learns how you react to alerts. The laptop learns how long you focus. Phone activity does not reach the laptop's model, and the Kotlin copies of the hazard model and bandit are not used by the app.
- **The laptop forecast needs about two hours of recorded focus** before it counts as personal. Until then it uses fixed starting weights.
- **No accuracy study has been done with real users.** The tests check the maths and use simulated people.

## Security

- Programs that run as the same Windows user can read the local token in `~/.dhyan/endpoint.json` and talk to the engine. If you start the engine by hand, set `TWIN_TOKEN` yourself. Without it the engine makes a random one and no client can connect.
- The pairing protocol and sync encryption have not had an independent security audit.

## Alerts on Android

- Hunch hides an alert with Android's snooze. Android cannot cancel a snooze, so "Show now" snoozes it again for a moment and the alert returns a second or two later.
- If you uninstall Hunch during a session, held alerts come back when their snooze ends.
- The feed timer counts time in an app. It does not read the screen or count swipes.
- An alert whose kind Hunch does not know gets no estimate and is shown, except in a focus session you started.

## Written and tested, but not connected to the app

These modules have unit tests and no user-visible effect yet: walk-away detection, flip to focus, pausing on calls, quick-unlock detection and earbud detection in the phone app.

## Platforms

- Windows 10 and 11, and Android 8 or later. The phone app has been checked on an Android 14 emulator and with unit tests. Other versions and phone brands need testing. macOS and Linux builds are not published. iOS does not allow an app to read other apps' notifications.
- The Windows installer is not code-signed, so SmartScreen shows a warning. Check downloads against `SHA256SUMS.txt`.
- The Android app is installed as an APK. Google Play restricts the Accessibility access that the app blocker and the feed timer use.
- "Delete everything on this phone" clears the phone only. The laptop keeps its own data.
