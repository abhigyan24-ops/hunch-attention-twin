package com.dhyan.app.qs

import android.service.quicksettings.Tile
import org.junit.Assert.assertEquals
import org.junit.Test

class HunchQuickSettingsTileTest {
    @Test fun rendersActiveAndInactiveStates() {
        assertEquals(
            TilePresentation("Hunch focus", "25m left • 3 held", Tile.STATE_ACTIVE),
            HunchQuickSettingsTileService.computeTilePresentation(true, 25, 3),
        )
        assertEquals(
            TilePresentation("Hunch focus", "Tap to start focus", Tile.STATE_INACTIVE),
            HunchQuickSettingsTileService.computeTilePresentation(false, 0, 3),
        )
    }

    @Test fun remainingTimeRoundsUpAndNeverGoesNegative() {
        assertEquals(25, CompanionPreferences.remainingMinutes(25 * 60_000L, 0L))
        assertEquals(1, CompanionPreferences.remainingMinutes(1_000L, 0L))
        assertEquals(0, CompanionPreferences.remainingMinutes(1_000L, 1_000L))
        assertEquals(0, CompanionPreferences.remainingMinutes(0L, 5_000L))
    }
}
