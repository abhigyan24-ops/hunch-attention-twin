package com.dhyan.app.privacy

import org.junit.Assert.assertEquals
import org.junit.Test

class PrivacyLedgerManagerTest {
    private class MemoryStorage(
        var day: String = "", var counts: Map<LedgerCount, Int> = emptyMap()
    ) : LedgerStorage {
        override fun load() = day to counts
        override fun save(day: String, counts: Map<LedgerCount, Int>) { this.day = day; this.counts = counts }
    }

    @Test fun `counts add up and survive a restart`() {
        val storage = MemoryStorage()
        PrivacyLedgerManager(storage) { "2026-01-01" }.apply {
            add(LedgerCount.APP_BLOCKED)
            add(LedgerCount.FOCUS_MINUTE, 25)
            add(LedgerCount.FOCUS_MINUTE, 0)
        }
        val reopened = PrivacyLedgerManager(storage) { "2026-01-01" }
        assertEquals(LedgerSnapshot(appsBlocked = 1, focusMinutes = 25), reopened.snapshot.value)
    }

    @Test fun `a new day starts from zero`() {
        var today = "2026-01-01"
        val ledger = PrivacyLedgerManager(MemoryStorage()) { today }
        ledger.add(LedgerCount.NOTIFICATION_HELD, 4)
        today = "2026-01-02"
        ledger.refresh()
        assertEquals(LedgerSnapshot(), ledger.snapshot.value)
        ledger.add(LedgerCount.NOTIFICATION_HELD)
        assertEquals(1, ledger.snapshot.value.notificationsHeld)
    }

    @Test fun `forgetting today clears what is stored`() {
        val storage = MemoryStorage()
        val ledger = PrivacyLedgerManager(storage) { "2026-01-01" }
        ledger.add(LedgerCount.CODE_PASSED, 3)
        ledger.resetToday()
        assertEquals(LedgerSnapshot(), ledger.snapshot.value)
        assertEquals(emptyMap<LedgerCount, Int>(), storage.counts)
    }
}
