package com.dhyan.app.widget

import org.junit.Assert.assertEquals
import org.junit.Test

class HunchFlowWidgetProviderTest {
    @Test fun showsTheRunningSession() {
        assertEquals(
            WidgetDisplayModel("95m focused today", "12m left • 3 held", "End session"),
            HunchFlowWidgetProvider.formatWidgetState(12, 95, 3),
        )
    }

    @Test fun showsAnIdleDay() {
        assertEquals(
            WidgetDisplayModel("0m focused today", "No session running", "Start 25 min"),
            HunchFlowWidgetProvider.formatWidgetState(0, 0, 0),
        )
        assertEquals("No session running • 2 held", HunchFlowWidgetProvider.formatWidgetState(0, 0, 2).shield)
    }
}
