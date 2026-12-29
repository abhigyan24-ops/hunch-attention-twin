# Hunch Privacy Architecture & Data Specification

Hunch records counts, categories and durations. It does not store what you type, read or receive.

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

## 1. Privacy Principles
1. **Counts and Durations Only:** We count edits, app switches, notifications, and duration of active spans. We never record what you type, read, or see.
2. **Salted One-Way Hashes:** Identifiers such as workspace projects, branches, and senders are hashed using `HMAC-SHA256` with an installation-unique 32-byte cryptographic salt generated on first run. Hashes cannot be reversed to discover workspace or contact names.
3. **Local State Isolation:** Editor snapshots for resume assistance remain strictly in `workspaceState` and never enter outbox queues or network sockets.
4. **Fail-Open Actuation:** If the attention engine or sync link is unavailable, notification delivery immediately defaults to unblocked pass-through.
5. **No Analytics or Telemetry:** No user analytics, error tracking SDKs, or background telemetry are compiled into any binary.

## 2. Retention and Data Deletion
- **Local Storage:** Phone records are persisted in on-device Room SQLite databases (`dhyan.db`).
- **Desktop Session History:** The Windows app keeps the last 200 focus sessions (kind of task, start and end time, planned and focused minutes) in `sessions.json` on your computer. Settings has a "Delete history" button.
- **One-Tap Reset:** Settings features a "Delete everything on this phone" action that deletes decisions, held notifications, events and learned parameters from the phone. The laptop keeps its own data.
