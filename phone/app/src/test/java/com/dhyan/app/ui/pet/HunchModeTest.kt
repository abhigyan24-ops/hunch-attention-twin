package com.dhyan.app.ui.pet

import com.dhyan.app.ui.model.HunchMode
import org.junit.Assert.assertEquals
import org.junit.Test

class HunchModeTest {
    @Test fun aChosenModeStaysAtAnyHour() {
        assertEquals(HunchMode.DEEP, HunchMode.DEEP.resolve(23, "studying"))
    }

    @Test fun autoFollowsTheTimeFirstThenTheTask() {
        assertEquals(HunchMode.QUIET, HunchMode.AUTO.resolve(23, "coding"))
        assertEquals(HunchMode.DEEP, HunchMode.AUTO.resolve(10, "coding"))
        assertEquals(HunchMode.SPRINT, HunchMode.AUTO.resolve(10, "studying"))
        assertEquals(HunchMode.STANDARD, HunchMode.AUTO.resolve(10, null))
    }
}
