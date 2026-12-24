package com.dhyan.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.dhyan.app.ui.model.SimulationResult
import java.util.Locale

@Composable
fun TimelineBars(sim: SimulationResult, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.colorScheme
    val maximum = maxOf(sim.expectedLostShowMin, sim.expectedLostSuppressMin, 0.01)
    Card(modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = colors.surfaceContainerLow)) {
        Column(Modifier.padding(24.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
            Text("Focus time lost", style = MaterialTheme.typography.titleLarge)
            Text("Simulated, not measured", style = MaterialTheme.typography.bodySmall,
                color = colors.onSurfaceVariant)
            OutcomeRow("If shown", sim.expectedLostShowMin, sim.pDistractionShow, maximum, colors.secondary)
            OutcomeRow("If held", sim.expectedLostSuppressMin, sim.pDistractionSuppress, maximum, colors.primary)
            HorizontalDivider(color = colors.outlineVariant)
            Text(String.format(Locale.US, "Holding it saves %.1f to %.1f min in 8 out of 10 simulated cases",
                sim.ciLowShowMin, sim.ciHighShowMin), style = MaterialTheme.typography.bodyMedium,
                color = colors.onSurfaceVariant)
        }
    }
}

@Composable
private fun OutcomeRow(label: String, lostMin: Double, probability: Double, maximum: Double, color: Color) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(label, style = MaterialTheme.typography.titleMedium)
        Text(String.format(Locale.US, "%.1f min on average, %.0f%% chance of losing a minute or more",
            lostMin, probability * 100), style = MaterialTheme.typography.bodyMedium)
        Box(Modifier.fillMaxWidth().height(6.dp).background(MaterialTheme.colorScheme.surfaceContainerHigh)) {
            Box(Modifier.fillMaxWidth((lostMin / maximum).toFloat().coerceIn(0f, 1f)).height(6.dp).background(color))
        }
    }
}
