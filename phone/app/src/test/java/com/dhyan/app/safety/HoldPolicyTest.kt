package com.dhyan.app.safety

import com.dhyan.app.twin.decision.PolicyMode
import com.dhyan.app.twin.decision.PolicySettings
import com.dhyan.app.twin.model.DeclaredSession
import com.dhyan.app.twin.model.TaskType
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HoldPolicyTest {
    private fun hold(
        mode: PolicyMode, stop: Boolean = false, isProtected: Boolean = false,
        session: Boolean = false, model: Boolean = true, deep: Boolean = false
    ) = HoldPolicy.shouldHold(PolicySettings(mode = mode, killSwitch = stop), isProtected, session, model, deep)

    @Test fun `off and dry run never touch an alert outside a session`() {
        for (mode in listOf(PolicyMode.OFF, PolicyMode.DRY_RUN)) assertFalse(hold(mode, model = true, deep = true))
    }

    @Test fun `a session holds in every mode`() {
        PolicyMode.entries.forEach { assertTrue(hold(it, session = true, model = false)) }
    }

    @Test fun `protected alerts and the emergency stop always win`() {
        PolicyMode.entries.forEach {
            assertFalse(hold(it, session = true, isProtected = true, deep = true))
            assertFalse(hold(it, session = true, stop = true, deep = true))
        }
    }

    @Test fun `live mode follows the model or deep focus`() {
        assertTrue(hold(PolicyMode.LIVE, model = true))
        assertTrue(hold(PolicyMode.LIVE, model = false, deep = true))
        assertFalse(hold(PolicyMode.LIVE, model = false))
    }

    @Test fun `a session counts only while it is running`() {
        val session = DeclaredSession(TaskType.CODING, 25.0, false, startedTs = 1_000L)
        val end = 1_000L + 25 * 60_000L
        assertEquals(end, HoldPolicy.activeSessionEndMs(session, 1_000L))
        assertNull(HoldPolicy.activeSessionEndMs(session, 999L))
        assertNull(HoldPolicy.activeSessionEndMs(session, end))
        assertNull(HoldPolicy.activeSessionEndMs(session.copy(plannedMin = Double.NaN), 1_000L))
        assertNull(HoldPolicy.activeSessionEndMs(null, 1_000L))
    }

    @Test fun `alerts wait for the end of the session, however long it is`() {
        assertEquals(50 * 60_000L, HoldPolicy.holdMs(5.0, sessionEndMs = 50 * 60_000L, nowMs = 0L))
        assertEquals(5 * 60_000L, HoldPolicy.holdMs(5.0, null, 0L))
        assertEquals(15 * 60_000L, HoldPolicy.holdMs(null, null, 0L))
        assertEquals(60_000L, HoldPolicy.holdMs(null, 10L, 0L))
    }
}
