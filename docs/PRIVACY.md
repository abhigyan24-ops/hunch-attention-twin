# Hunch Privacy Architecture & Data Specification

Hunch mostly records counts, categories and durations. It does not store the text of your notifications, messages or files. The exceptions are listed under [What is stored as text](#what-is-stored-as-text).

The manifest below describes the activity events each client records for learning.

```json:privacy-manifest
{
  "contractVersion": "1.0.0",
  "laptop": {
    "records": ["app_category", "hashed_task_id", "idle_time_seconds", "activity_counts"],
    "forbidden": ["typed_text", "keystroke_chars", "window_contents", "screenshots"]
  },
  "phone": {
    "records": ["app_category", "screen_state", "unlock_events", "notification_category", "hashed_sender", "interaction_counts"],
    "forbidden": ["notification_text", "message_body", "notification_title", "contacts", "gps_location"]
  },
  "vscode": {
    "records": ["edit_counts", "save_counts", "switch_counts", "task_category", "salted_workspace_hash"],
    "forbidden": ["source_code", "file_name", "file_path", "branch_name", "commit_message", "terminal_command"]
  }
}
```

## What is stored as text

These stay in the engine's database on your computer. They are never sent to the phone or the internet.

| From | What | When |
|---|---|---|
| VS Code | File path, line and column, nearby function name, workspace name, last build or test task and its result | When a resume point is taken, such as when the window loses focus |
| VS Code | Path of the saved file inside the workspace | On save |
| VS Code | Build and test task names, workspace name | While tasks run and while you work |
| VS Code | Notes you type to park a thought | When you save one |
| Browser | Address and title of a page | Only when you choose "Save for later" |
| Phone | Text you share with "Send to Hunch Desk" | Only when you share it. It waits on the phone until it can be sent |

**Hunch: Pause Tracking** stops new VS Code activity, resume points and task names. The `dhyan.exclude.*` settings leave out matching files, and an excluded workspace also has its task and workspace names left out. Notes you type yourself are saved either way.

The desktop app keeps a log of warnings and crashes in its `logs` folder, up to about 2 MB. Keys, tokens and user folder names are blanked. It is never sent anywhere. **Settings, Delete all my data** removes everything the desktop app and engine have stored, including this log.

## 1. Privacy Principles
1. **Counts first:** Learning uses counts of edits, app switches and notifications, and lengths of active spans.
2. **Salted hashes:** VS Code task keys use `HMAC-SHA256` with a random 32-byte salt. The phone stores senders as a truncated `SHA-256` of a random per-install salt and the name. A hash hides a name from casual reading, but someone who has both the database and the salt could test guesses against it.
3. **Resume points:** VS Code keeps a resume point in `workspaceState` and also sends a copy to the engine on the same computer. It never goes into the event queue.
4. **Fail-Open Actuation:** If the attention engine or sync link is unavailable, notification delivery immediately defaults to unblocked pass-through.
5. **No Analytics or Telemetry:** No user analytics, error tracking SDKs, or background telemetry are compiled into any binary.

## When Hunch uses the network

- **Update checks:** the desktop app, the engine and the phone ask GitHub for the latest release. The desktop app downloads updates from there.
- **Phone sync:** end-to-end encrypted. By default the two connect through the Hunch relay on the internet (run on Cloudflare), so they work on any network. The relay sees IP addresses, room IDs, message sizes and timing, not contents. Text you send with "Send to Hunch Desk" travels this way, only to your own computer. To pair, you scan the QR code the computer shows. The scanner is part of Google Play services, runs on the phone, and Hunch needs no camera permission. If you choose **Use this Wi-Fi only**, nothing goes through the internet: the desktop app listens on port 47823 while a phone is paired or pairing, only devices on your local network can reach it, and a paired phone, or a phone that is pairing, finds the computer by asking the local network on the same port.

## 2. Retention and Data Deletion
- **Local Storage:** Phone records are persisted in on-device Room SQLite databases (`dhyan.db`).
- **Desktop Session History:** The Windows app keeps the last 200 focus sessions (kind of task, start and end time, planned and focused minutes) in `sessions.json` on your computer. Settings has a "Delete history" button.
- **One-Tap Reset:** Settings features a "Delete everything on this phone" action that deletes decisions, held notifications, events and learned parameters from the phone. The laptop keeps its own data.
