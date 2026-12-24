package com.dhyan.app.qs

import android.content.Context
import com.dhyan.app.DhyanApplication
import com.dhyan.app.privacy.PrivacyLedgerManager
import com.dhyan.app.twin.model.DeclaredSession
import com.dhyan.app.twin.model.TaskType
import com.dhyan.app.widget.HunchFlowWidgetProvider

/** What the Quick Settings tile and the home-screen widget show. Written by SessionMonitor. */
object CompanionPreferences {
    private const val NAME = "hunch_companion_prefs"
    private const val KEY_SESSION_END_MS = "session_end_ms"
    private const val KEY_SESSION_START_MS = "session_start_ms"
    private const val KEY_SESSION_TASK = "session_task"
    private const val KEY_HELD_COUNT = "hunch_held_count"
    const val QUICK_SESSION_MINUTES = 25.0

    data class State(val remainingMinutes: Int, val heldCount: Int, val focusMinutesToday: Int) {
        val isActive: Boolean get() = remainingMinutes > 0
    }

    private fun prefs(context: Context) = context.getSharedPreferences(NAME, Context.MODE_PRIVATE)

    fun state(context: Context, nowMs: Long = System.currentTimeMillis()): State {
        val ledger = PrivacyLedgerManager.getInstance(context).apply { refresh() }
        return State(
            remainingMinutes = remainingMinutes(prefs(context).getLong(KEY_SESSION_END_MS, 0L), nowMs),
            heldCount = prefs(context).getInt(KEY_HELD_COUNT, 0),
            focusMinutesToday = ledger.snapshot.value.focusMinutes,
        )
    }

    /** Rounds up, so a session with 30 seconds left still reads "1m left". */
    fun remainingMinutes(endMs: Long, nowMs: Long): Int =
        if (endMs <= nowMs) 0 else ((endMs - nowMs + 59_999L) / 60_000L).coerceAtMost(Int.MAX_VALUE.toLong()).toInt()

    fun setSession(context: Context, session: DeclaredSession?) {
        val endMs = session?.let { it.startedTs + (it.plannedMin * 60_000.0).toLong() } ?: 0L
        prefs(context).edit()
            .putLong(KEY_SESSION_END_MS, endMs)
            .putLong(KEY_SESSION_START_MS, session?.startedTs ?: 0L)
            .putString(KEY_SESSION_TASK, session?.task?.name)
            .apply()
        HunchFlowWidgetProvider.refresh(context)
    }

    /** The session that was running when Android stopped the app, if it is not over yet. */
    fun savedSession(context: Context, nowMs: Long = System.currentTimeMillis()): DeclaredSession? {
        val start = prefs(context).getLong(KEY_SESSION_START_MS, 0L)
        val end = prefs(context).getLong(KEY_SESSION_END_MS, 0L)
        if (start <= 0L || start > nowMs || end <= nowMs) return null
        val task = TaskType.entries.firstOrNull { it.name == prefs(context).getString(KEY_SESSION_TASK, null) }
        return DeclaredSession(task ?: TaskType.UNKNOWN, (end - start) / 60_000.0, false, start)
    }

    fun setHeldCount(context: Context, count: Int) {
        prefs(context).edit().putInt(KEY_HELD_COUNT, count.coerceAtLeast(0)).apply()
        HunchFlowWidgetProvider.refresh(context)
    }

    /** Starts a real 25 minute session, or ends the one that is running. */
    fun toggle(context: Context) {
        val sync = runCatching { DhyanApplication.syncManager }.getOrNull() ?: return
        if (state(context).isActive) sync.endFocusSession() else sync.startFocusSession(QUICK_SESSION_MINUTES, "coding")
    }
}
