package com.dhyan.app.ui.model

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import com.dhyan.app.ui.components.uiPrefs
import com.dhyan.app.ui.pet.PetDistractionController
import java.util.Calendar

/** Ways of working, the same names as on the computer. Standard changes nothing. */
enum class HunchMode(
    val label: String,
    val blurb: String,
    val minutes: Int?,
    val pace: Float,
    val quiet: Boolean,
    val accent: Color,
    val lightAccent: Color
) {
    STANDARD("Standard", "Your usual Hunch, with gentle nudges.", null, 1f, false, Color(0xFF93FBE6), Color(0xFF086F5A)),
    DEEP("Deep", "90 minute sessions. The floating pet nudges sooner.", 90, 0.6f, false, Color(0xFFC4B5FD), Color(0xFF4A32A8)),
    SPRINT("Sprint", "Short 25 minute sessions.", 25, 1f, false, Color(0xFF93C5FF), Color(0xFF124A85)),
    QUIET("Quiet", "No nudges from the floating pet.", null, 1f, true, Color(0xFFB8C9D9), Color(0xFF38495A)),
    AUTO("Auto", "Quiet at night, Deep for coding, Sprint for studying.", null, 1f, false, Color(0xFF93FBE6), Color(0xFF086F5A));

    /** What Auto means right now. Night wins over the task, so a late session stays calm. */
    fun resolve(hour: Int, task: String?): HunchMode = when {
        this != AUTO -> this
        hour >= 22 || hour < 6 -> QUIET
        task == "coding" -> DEEP
        task == "studying" -> SPRINT
        else -> STANDARD
    }
}

object ModeChoice {
    var selected by mutableStateOf(HunchMode.STANDARD)
        private set

    fun load(context: Context) {
        val saved = uiPrefs(context).getString("mode", null)
        selected = HunchMode.entries.firstOrNull { it.name == saved } ?: HunchMode.STANDARD
    }

    fun select(context: Context, mode: HunchMode) {
        selected = mode
        uiPrefs(context).edit().putString("mode", mode.name).apply()
    }

    fun active(task: String?): HunchMode =
        selected.resolve(Calendar.getInstance().get(Calendar.HOUR_OF_DAY), task)

    fun applyTo(controller: PetDistractionController, task: String?) {
        val mode = active(task)
        controller.muted = mode.quiet
        controller.pace = mode.pace
    }
}
