package com.dhyan.app.ui.components

import android.content.Context
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

val DAILY_GOALS = listOf(60, 120, 180, 240)
private const val PREFS = "hunch_ui"

/** Display choices only. Nothing here changes what Hunch records or holds. */
fun uiPrefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

internal fun goalShare(minutes: Int, goal: Int): Float = if (goal <= 0) 0f else (minutes.toFloat() / goal).coerceIn(0f, 1f)

fun goalLabel(minutes: Int): String = "${minutes / 60} h"

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DailyGoalCard(focusMinutes: Int) {
    val context = LocalContext.current
    var goal by remember { mutableIntStateOf(uiPrefs(context).getInt("goal_min", 120)) }
    var choosing by remember { mutableStateOf(false) }
    val share = goalShare(focusMinutes, goal)
    val track = MaterialTheme.colorScheme.surfaceContainerHigh
    val fill = if (share >= 1f) Color(0xFFE8933C) else MaterialTheme.colorScheme.primary
    PastelSquircleCard {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            Canvas(Modifier.size(76.dp).semantics { contentDescription = "${(share * 100).toInt()}% of today's goal" }) {
                val stroke = Stroke(9.dp.toPx(), cap = StrokeCap.Round)
                val inset = androidx.compose.ui.geometry.Offset(stroke.width / 2, stroke.width / 2)
                val arc = androidx.compose.ui.geometry.Size(size.width - stroke.width, size.height - stroke.width)
                drawArc(track, 0f, 360f, false, inset, arc, style = stroke)
                if (share > 0f) drawArc(fill, -90f, 360f * share, false, inset, arc, style = stroke)
            }
            Column(Modifier.weight(1f)) {
                Text("$focusMinutes min focused today", style = MaterialTheme.typography.titleMedium)
                Text(
                    if (share >= 1f) "You reached today's goal." else "${goal - focusMinutes} min left of your ${goalLabel(goal)} goal.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                TextButton(onClick = { choosing = !choosing }, contentPadding = PaddingValues(0.dp)) { Text("Change goal") }
            }
        }
        if (choosing) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            DAILY_GOALS.forEach { minutes ->
                ContextChip(goalLabel(minutes), goal == minutes, {
                    goal = minutes
                    uiPrefs(context).edit().putInt("goal_min", minutes).apply()
                    choosing = false
                })
            }
        }
    }
}
