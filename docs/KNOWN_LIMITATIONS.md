# Known limitations

Hunch is a public beta. These are the gaps that matter most.

## Learning

- **Nudge selection is not learned yet.** A contextual bandit (LinUCB) is implemented and tested in `engine/twin/ml_model.py`, but nothing in the apps rewards it, so its suggestion is only a default.
- **The phone and laptop learn separately.** The phone learns how you react to alerts. The laptop learns how long you focus. Phone activity does not reach the laptop's model, and the Kotlin copies of the hazard model and bandit are not used by the app.
- **The laptop forecast needs about two hours of recorded focus** before it counts as personal. Until then it uses fixed starting weights.
- **No accuracy study has been done with real users.** The tests check the maths and use simulated people.

## Security

- The local engine accepts requests from any program on the same computer while it uses its default token.
- The pairing protocol and sync encryption have not had an independent security audit.

## Platforms

- Windows 10 and 11, and Android 10 or later. macOS and Linux builds are not published. iOS does not allow an app to read other apps' notifications.
- The Windows installer is not code-signed, so SmartScreen shows a warning. Check downloads against `SHA256SUMS.txt`.
- The Android app is installed as an APK. Google Play restricts the Accessibility access that the scroll detection needs.
- "Wipe & Reset My Data" on the phone clears the phone only. The laptop keeps its own data.
