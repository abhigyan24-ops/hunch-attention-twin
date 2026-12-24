package com.dhyan.app.qs

import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

data class TilePresentation(val label: String, val subtitle: String, val state: Int)

class HunchQuickSettingsTileService : TileService() {
    override fun onStartListening() {
        super.onStartListening()
        render()
    }

    override fun onClick() {
        super.onClick()
        if (isLocked) unlockAndRun { toggle() } else toggle()
    }

    private fun toggle() {
        val starting = !CompanionPreferences.state(this).isActive
        CompanionPreferences.toggle(this)
        // The session itself is recorded a moment later, so show the outcome the user just asked for.
        render(if (starting) CompanionPreferences.QUICK_SESSION_MINUTES.toInt() else 0)
    }

    private fun render(remainingMinutes: Int = CompanionPreferences.state(this).remainingMinutes) {
        val presentation = computeTilePresentation(
            remainingMinutes > 0, remainingMinutes, CompanionPreferences.state(this).heldCount,
        )
        qsTile?.apply {
            label = presentation.label
            if (Build.VERSION.SDK_INT >= 29) subtitle = presentation.subtitle
            state = presentation.state
            updateTile()
        }
    }

    companion object {
        fun computeTilePresentation(isActive: Boolean, remainingMins: Int, heldCount: Int): TilePresentation =
            if (isActive) TilePresentation(
                "Hunch focus", "${remainingMins.coerceAtLeast(0)}m left • ${heldCount.coerceAtLeast(0)} held",
                Tile.STATE_ACTIVE,
            ) else TilePresentation("Hunch focus", "Tap to start focus", Tile.STATE_INACTIVE)
    }
}
