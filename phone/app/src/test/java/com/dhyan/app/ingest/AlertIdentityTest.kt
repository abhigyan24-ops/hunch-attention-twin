package com.dhyan.app.ingest

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AlertIdentityTest {
    private fun name(tag: String? = "a", alert: Long = 100, post: Long = 200) =
        AlertIdentity.hash("com.example", 1, tag, alert, post, null)

    @Test fun `an alert that returns later keeps its name`() = assertEquals(name(post = 200), name(post = 90_000))

    @Test fun `a newer alert in the same place gets a new name`() = assertNotEquals(name(alert = 100), name(alert = 101))

    @Test fun `alerts with the same id and another tag differ`() = assertNotEquals(name(tag = "a"), name(tag = "b"))

    @Test fun `without an alert time the post time is used`() =
        assertNotEquals(name(alert = 0, post = 1), name(alert = 0, post = 2))

    @Test fun `recent alerts are remembered up to the limit`() {
        val recent = RecentAlerts(capacity = 2)
        assertTrue(recent.add("a"))
        assertFalse(recent.add("a"))
        recent.add("b"); recent.add("c")
        assertTrue(recent.add("a"))
    }
}
