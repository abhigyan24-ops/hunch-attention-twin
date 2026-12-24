package com.dhyan.app.session

import com.dhyan.app.twin.model.DeclaredSession
import com.dhyan.app.twin.model.TaskType
import org.junit.Assert.assertEquals
import org.junit.Test

class SessionMonitorTest {
    private val session = DeclaredSession(TaskType.CODING, 25.0, false, startedTs = 0L)

    @Test fun `only time really spent is counted`() {
        assertEquals(0, SessionMonitor.focusedMinutes(session, 59_000L))
        assertEquals(10, SessionMonitor.focusedMinutes(session, 10 * 60_000L + 5_000L))
        assertEquals(25, SessionMonitor.focusedMinutes(session, 90 * 60_000L))
        assertEquals(0, SessionMonitor.focusedMinutes(session, -5L))
    }
}
