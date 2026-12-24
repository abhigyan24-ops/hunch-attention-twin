package com.dhyan.app.ui.tabs

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.dhyan.app.ui.components.ChartBar
import com.dhyan.app.ui.components.PastelSquircleCard
import com.dhyan.app.ui.components.PastelTone
import com.dhyan.app.ui.components.RecordedShareRing
import com.dhyan.app.ui.components.RoundedBarChart
import com.dhyan.app.ui.viewmodel.InsightsUiState
import com.dhyan.app.ui.viewmodel.InsightsViewModel
import java.util.Locale

/** Counts and learned values from this phone. A card without data says so instead of guessing. */
@Composable
fun InsightsTab(viewModel: InsightsViewModel, modifier: Modifier = Modifier) {
    val state by viewModel.uiState.collectAsState()
    LaunchedEffect(viewModel) { viewModel.refresh() }
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text("Your attention,\nover time.", style = MaterialTheme.typography.headlineLarge)

        PastelSquircleCard(tone = PastelTone.SAGE) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Column(Modifier.weight(1f)) {
                    Text("${state.totalDecisions}", style = MaterialTheme.typography.displayMedium)
                    Text(if (state.totalDecisions == 1) "alert looked at" else "alerts looked at", style = MaterialTheme.typography.titleMedium)
                }
                if (state.totalDecisions > 0) RecordedShareRing(state.shownAtOnce, state.totalDecisions, "Not held")
            }
            if (state.totalDecisions == 0) Note("Hunch starts counting when it can see your alerts. Turn that on in the Focus tab.")
        }

        PastelSquircleCard(tone = PastelTone.LAVENDER) {
            Text("Focus time protected", style = MaterialTheme.typography.titleMedium)
            val minutes = state.estimatedMinutesProtected
            if (minutes == null) {
                Note("Appears after the first held alert.")
            } else {
                Text(String.format(Locale.US, "about %.0f min", minutes), style = MaterialTheme.typography.headlineLarge)
                Note("An estimate from the model for the last ${InsightsUiState.WINDOW_DAYS} days, not a measurement.")
            }
        }

        PastelSquircleCard {
            Text("When alerts arrive", style = MaterialTheme.typography.titleMedium)
            val byHour = state.alertsByHour
            if (byHour.sum() == 0) {
                Note("No alerts in the last ${InsightsUiState.WINDOW_DAYS} days.")
            } else {
                RoundedBarChart(PARTS_OF_DAY.map { (label, hours) ->
                    ChartBar(label, hours.sumOf { byHour[it] }.toFloat())
                })
                val busiest = byHour.indices.maxBy { byHour[it] }
                Note(String.format(Locale.US, "Busiest hour: %02d:00 with %d %s. Last %d days.",
                    busiest, byHour[busiest], if (byHour[busiest] == 1) "alert" else "alerts", InsightsUiState.WINDOW_DAYS))
            }
        }

        PastelSquircleCard(tone = PastelTone.SAND) {
            Text("What Hunch has learned", style = MaterialTheme.typography.titleMedium)
            if (state.learned.isEmpty()) {
                Note("Nothing yet. A value appears once at least five observations stand behind it. It needs usage access.")
            }
            state.learned.forEach { item ->
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(item.label, style = MaterialTheme.typography.bodyLarge)
                        Note("from ${item.observations} observations")
                    }
                    Text(item.value, style = MaterialTheme.typography.titleMedium)
                }
            }
        }

        PastelSquircleCard {
            Text("What happened to alerts", style = MaterialTheme.typography.titleMedium)
            CountLine("Waiting now", state.heldCount + state.snoozedCount)
            CountLine("Held, then shown", state.releasedCount)
            CountLine("Could not be held", state.failedOpenCount + state.unknownCount)
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            Note("What the model suggested, including suggestions it did not act on")
            CountLine("Show", state.allowCount)
            CountLine("Wait a little", state.delayCount)
            CountLine("Keep for a break", state.digestCount)
            CountLine("Show silently", state.silentCount)
        }
        Spacer(Modifier.height(84.dp))
    }
}

private val PARTS_OF_DAY = listOf(
    "Night" to (0..5), "Morning" to (6..11), "Afternoon" to (12..17), "Evening" to (18..23)
)

@Composable
private fun Note(text: String) {
    Text(text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

@Composable
private fun CountLine(label: String, count: Int) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, style = MaterialTheme.typography.bodyLarge)
        Text(count.toString(), style = MaterialTheme.typography.titleMedium)
    }
}
