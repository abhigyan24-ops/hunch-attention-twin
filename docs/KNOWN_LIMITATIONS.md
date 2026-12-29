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
