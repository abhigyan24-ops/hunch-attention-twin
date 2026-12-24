package com.dhyan.app.ingest

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Test

class SenderIdentityTest {
    @Test fun `spacing and capitals do not matter`() {
        assertEquals(SenderIdentity.hash("Asha Rao", "s"), SenderIdentity.hash("  asha   RAO ", "s"))
    }

    @Test fun `another phone gets another hash, and the name is not in it`() {
        assertNotEquals(SenderIdentity.hash("Asha", "one"), SenderIdentity.hash("Asha", "two"))
        assertFalse(SenderIdentity.hash("Asha", "one").contains("asha", ignoreCase = true))
    }
}
