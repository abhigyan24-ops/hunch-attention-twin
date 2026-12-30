# Hunch user guide

Hunch decides whether a notification can wait. It is a public beta. Read [Known limitations](KNOWN_LIMITATIONS.md) before you rely on it.

## What you need

| Part | Needed for | Get it |
|---|---|---|
| Android app (Android 8 or later) | Holding and showing notifications | `Hunch-<version>.apk` |
| Windows app (Windows 10 or 11) | Focus sessions and insights | `Hunch-Setup-<version>.exe` |
| macOS app | The same, on a Mac | `Hunch-<version>-mac-arm64.dmg` (Apple Silicon) or `-x64.dmg` (Intel) |
| VS Code extension | Coding activity and resume points | `dhyan.vsix` |
| Browser extension (Chrome or Edge) | Notices on Shorts and feeds, saving tabs | `hunch-browser-ext-<version>.zip` |

All files are on the [Releases page](https://github.com/abhigyan24-ops/hunch-attention-twin/releases). Each part works without the others, except that the two extensions need the desktop app (Windows or macOS). Where this guide says Windows app, the Mac app works the same way.

Check a download against `SHA256SUMS.txt` on the same page. In PowerShell: `Get-FileHash .\Hunch-Setup-2.1.0.exe`.

## Install

**Windows.** Run the installer. It is not code-signed, so Windows SmartScreen warns you. Choose **More info**, then **Run anyway**, after you have checked the file.

**macOS.** Open the `.dmg` and drag Hunch to Applications. It is not notarized by Apple, so the first launch is blocked: open **System Settings**, **Privacy & Security**, and choose **Open Anyway**, after you have checked the file (`shasum -a 256 <file>`). If macOS asks about incoming connections or the keychain, allow it: the first is how your phone connects, the second protects your tokens. The Mac app does not update itself, so download new versions from the Releases page. Shortcuts use Command inside the window and Control+Option for the two global ones.

**Android.** Open the APK and allow installing from that source. Hunch then explains each permission before Android asks for it. All of them are optional, but it cannot hold or show alerts without notification access. Android may block notification or accessibility access for apps installed this way. Hunch shows the extra step (**Open App info**) when that happens.

**VS Code.** Run `code --install-extension dhyan.vsix`. With the Windows app open, the extension connects by itself.

**Browser.**
1. Unzip the file into a folder you will keep.
2. Open `chrome://extensions` or `edge://extensions`, turn on **Developer mode**, and choose **Load unpacked** on that folder.
3. With the Windows app open, the extension's page shows a four-digit code and the app asks to connect. Check that the codes match and choose **Allow**. You do this once.

## Pair your phone with your laptop

You do this once. The two reconnect by themselves afterwards.

1. In the Windows app, open **Connect** and choose **Pair a phone**. Allow Hunch if Windows asks about the network.
2. On the phone, open **Settings**, choose **Pair a laptop**, then **Scan QR code**, and point it at the computer.
3. Check that both show the same digits and confirm on both.

Both must be on the same Wi-Fi, unless the app uses a relay server on the internet. If scanning does not work, type the address and code shown under **Can't scan?**

After that they reconnect by themselves, also when the laptop's address changes. Some guest and campus networks stop devices from finding each other; then type the address the laptop shows, or use your own relay ([`relay/README.md`](../relay/README.md), `wss://` only).

To stop, choose **Unpair** on either device.

## Everyday use

- **Focus session:** start one from the phone or from the Windows tray icon. Alerts that can wait are held until it ends.
- **Always shown:** calls, alarms, one-time passwords, emergency words and trusted senders. Add trusted senders in the phone's settings.
- **Get held alerts now:** choose **Bring all back**. They return after a second or two.
- **Trying it out:** under **Advanced settings**, **Send test alert** during a focus session shows that holding works.

## Your data

[PRIVACY.md](PRIVACY.md) lists what is recorded.

| To | Do this | What it clears |
|---|---|---|
| Stop VS Code tracking | Run **Hunch: Pause Tracking** | Nothing, it stops new entries |
| Leave files or folders out | Set `dhyan.exclude.globs`, `.languages` or `.workspaces` in VS Code | Nothing, it stops new entries |
| Remove today | **Forget today** on the phone, or **Hunch: Forget Today's History** in VS Code | Today's records on that device or in the engine. The day starts at 4 AM. The Windows app keeps its own activity log for 14 days |
| Start over on the phone | **Settings**, **Delete everything on this phone** | The phone only |

In the desktop app, **Settings** has **Delete history** for past sessions and **Delete all my data** for everything. Bedtime recovery files that you exported stay where you saved them.

## When something is wrong

| Problem | Try |
|---|---|
| An alert did not arrive | Check the held list in the app, then **Bring all back** |
| Hunch stops in the background | Allow it to ignore battery optimisation. Some phone brands need more |
| Browser extension says not connected | Check that the Windows app is open, then press Connect on the extension's page |
| Phone will not pair | Check that both are on the same Wi-Fi, that Windows has it set as a Private network and that it allowed Hunch, then start again for a new code |

For more help, see [Support](../SUPPORT.md). Report security problems as [SECURITY.md](../SECURITY.md) describes.
