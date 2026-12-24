package com.dhyan.app.privacy

import android.content.Context
import com.dhyan.app.util.LogicalDayUtil
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** What Hunch did today. Counts only, never content. */
data class LedgerSnapshot(
    val appTransitions: Int = 0,
    val notificationsHeld: Int = 0,
    val codesPassed: Int = 0,
    val appsBlocked: Int = 0,
    val scrollsInterrupted: Int = 0,
    val focusMinutes: Int = 0,
)

enum class LedgerCount { APP_TRANSITION, NOTIFICATION_HELD, CODE_PASSED, APP_BLOCKED, SCROLL_INTERRUPTED, FOCUS_MINUTE }

/** Where the counters live between runs: a day key and one number per [LedgerCount]. */
interface LedgerStorage {
    fun load(): Pair<String, Map<LedgerCount, Int>>
    fun save(day: String, counts: Map<LedgerCount, Int>)
}

/** Daily counters. They start again at 4 AM, the same day boundary the rest of Hunch uses. */
class PrivacyLedgerManager(
    private val storage: LedgerStorage,
    private val today: () -> String = { LogicalDayUtil.getLogicalDayKey() },
) {
    private var day: String
    private val counts = mutableMapOf<LedgerCount, Int>()
    private val state = MutableStateFlow(LedgerSnapshot())
    val snapshot: StateFlow<LedgerSnapshot> = state.asStateFlow()

    init {
        val (savedDay, saved) = storage.load()
        day = savedDay
        counts.putAll(saved)
        refresh()
    }

    @Synchronized
    fun add(what: LedgerCount, amount: Int = 1) {
        if (amount <= 0) return
        rollOver()
        counts[what] = (counts[what] ?: 0) + amount
        publish()
    }

    /** Clears yesterday's numbers when a screen opens on a new day. */
    @Synchronized
    fun refresh() {
        if (rollOver()) publish() else state.value = toSnapshot()
    }

    @Synchronized
    fun resetToday() {
        counts.clear()
        day = today()
        publish()
    }

    private fun rollOver(): Boolean {
        val now = today()
        if (now == day) return false
        day = now
        counts.clear()
        return true
    }

    private fun publish() {
        storage.save(day, counts.toMap())
        state.value = toSnapshot()
    }

    private fun toSnapshot() = LedgerSnapshot(
        appTransitions = counts[LedgerCount.APP_TRANSITION] ?: 0,
        notificationsHeld = counts[LedgerCount.NOTIFICATION_HELD] ?: 0,
        codesPassed = counts[LedgerCount.CODE_PASSED] ?: 0,
        appsBlocked = counts[LedgerCount.APP_BLOCKED] ?: 0,
        scrollsInterrupted = counts[LedgerCount.SCROLL_INTERRUPTED] ?: 0,
        focusMinutes = counts[LedgerCount.FOCUS_MINUTE] ?: 0,
    )

    companion object {
        @Volatile private var instance: PrivacyLedgerManager? = null

        fun getInstance(context: Context): PrivacyLedgerManager = instance ?: synchronized(this) {
            instance ?: PrivacyLedgerManager(PreferenceLedgerStorage(context.applicationContext)).also { instance = it }
        }
    }
}

private class PreferenceLedgerStorage(context: Context) : LedgerStorage {
    private val prefs = context.getSharedPreferences("privacy_ledger", Context.MODE_PRIVATE)

    override fun load(): Pair<String, Map<LedgerCount, Int>> =
        prefs.getString("day", "").orEmpty() to LedgerCount.entries.associateWith { prefs.getInt(it.name, 0) }

    override fun save(day: String, counts: Map<LedgerCount, Int>) {
        prefs.edit().putString("day", day)
            .apply { LedgerCount.entries.forEach { putInt(it.name, counts[it] ?: 0) } }
            .apply()
    }
}
