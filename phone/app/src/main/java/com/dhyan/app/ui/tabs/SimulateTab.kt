package com.dhyan.app.ui.tabs

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.*
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import com.dhyan.app.ui.components.*
import com.dhyan.app.ui.model.*
import com.dhyan.app.ui.viewmodel.SimulateViewModel
import com.dhyan.app.ui.viewmodel.SimulateUiState
import java.util.Locale
import kotlin.math.roundToInt

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SimulateTab(viewModel: SimulateViewModel, modifier: Modifier = Modifier) {
    val state by viewModel.uiState.collectAsState()
    LaunchedEffect(viewModel) { viewModel.refresh() }
    var advanced by rememberSaveable { mutableStateOf(false) }
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(24.dp)) {
        Text("What if this\nalert arrived?", style = MaterialTheme.typography.headlineLarge)
        SimCard("Whose habits?") {
            Text("A simulation only. Nothing here changes your real alerts.",
                style = MaterialTheme.typography.bodyMedium)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(PersonaCatalog.REAL_USER, PersonaCatalog.RAHUL, PersonaCatalog.ANIKA, PersonaCatalog.KABIR).forEach { persona ->
                    ContextChip(persona.name.substringBefore(" "), state.selectedPersona.id == persona.id,
                        { viewModel.selectPersona(persona) })
                }
            }
            if (state.selectedPersona.id != PersonaCatalog.REAL_USER.id) {
                Text("${state.selectedPersona.name} is a made-up example: ${state.selectedPersona.role.lowercase()}.",
                    style = MaterialTheme.typography.bodySmall)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Train on 14 simulated days", Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                    Switch(state.isTrained, { viewModel.setTrained(it) })
                }
            }
            if (state.isReplaying) {
                LinearProgressIndicator(progress = { state.replayProgress.coerceIn(0f, 1f) },
                    modifier = Modifier.fillMaxWidth())
                Text("Training…", style = MaterialTheme.typography.bodySmall)
            }
        }
        SimCard("Your context") {
            Text("Primary task", style = MaterialTheme.typography.titleSmall)
            listOf("Coding", "Studying", "Writing", "Gaming", "Browsing").chunked(2).forEachIndexed { row, tasks ->
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    tasks.forEachIndexed { column, task ->
                        Surface(onClick = { viewModel.setTask(task.lowercase()) },
                            modifier = Modifier.weight(1f).testTag("task-${task.lowercase()}").semantics {
                                selected = state.taskType.equals(task, true)
                                role = Role.RadioButton
                            }, shape = androidx.compose.foundation.shape.RoundedCornerShape(28.dp),
                            color = pastelSurface(listOf(PastelTone.SAGE, PastelTone.LAVENDER, PastelTone.SAND, PastelTone.SKY)[(row * 2 + column) % 4]),
                            border = androidx.compose.foundation.BorderStroke(if (state.taskType.equals(task, true)) 2.dp else 0.dp,
                                if (state.taskType.equals(task, true)) MaterialTheme.colorScheme.onSurface else androidx.compose.ui.graphics.Color.Transparent)) {
                            Text(task, Modifier.padding(20.dp), style = MaterialTheme.typography.titleMedium)
                        }
                    }
                }
            }
            SemicircularTickDial(state.hoursWorked.toFloat(), 0f..10f,
                String.format(Locale.US, "%.1f", state.hoursWorked), "hours worked today",
                onValueChange = { viewModel.setHoursWorked(it.toDouble()) })
            Slider(state.hoursWorked.toFloat(), { viewModel.setHoursWorked(it.toDouble()) }, valueRange = 0f..10f)
            Text("More hours worked means more tired, and easier to interrupt.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        SimCard("The alert") {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                state.availableApps.forEach { appOption ->
                    ContextChip(
                        label = appOption.label,
                        isSelected = state.simApp == appOption.label,
                        onClick = { viewModel.selectApp(appOption) }
                    )
                }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Column(Modifier.weight(1f)) {
                    Text("Trusted sender", style = MaterialTheme.typography.titleMedium)
                    Text("Always shown", style = MaterialTheme.typography.bodySmall)
                }
                Switch(state.simIsVip, { viewModel.setIsVip(it) })
            }
        }
        TextButton(onClick = { advanced = !advanced }) {
            Text(if (advanced) "Fewer options" else "More options")
        }
        if (advanced) SimCard("More options") {
            Text("How focused you are",
                style = MaterialTheme.typography.bodySmall)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(AttentionState.DEEP_FOCUS, AttentionState.WORKING, AttentionState.DRIFTING,
                    AttentionState.DISTRACTED).forEach { attention ->
                    ContextChip(attention.label, state.attentionState == attention, { viewModel.setAttentionState(attention) })
                }
            }
            Text("Minutes in state · ${state.minutesInState}")
            Slider(state.minutesInState.toFloat(), { viewModel.setMinutesInState(it.roundToInt()) }, valueRange = 5f..120f)
            Text("Hour of day · ${state.currentHour}:00 · ${state.hourBand}")
            Slider(state.currentHour.toFloat(), { viewModel.setCurrentHour(it.roundToInt()) }, valueRange = 0f..23f)
            Text(String.format(Locale.US, "Urgency · %.2f", state.simUrgency))
            Slider(state.simUrgency.toFloat(), { viewModel.setUrgency(it.toDouble()) }, valueRange = 0f..1f)
            Text("Repeat count · ${state.simRepeatCount}")
            Slider(state.simRepeatCount.toFloat().coerceIn(0f, 10f),
                { viewModel.setRepeatCount(it.roundToInt()) }, valueRange = 0f..10f, steps = 9)
        }
        if (state.isFailOpen) {
            SimCard("Shown") {
                Text("Hunch would show this alert. When it is not sure, it never holds.",
                    style = MaterialTheme.typography.bodyLarge)
            }
        } else {
            VerdictCard(state.simulationResult.verdict, state.simulationResult.verdict.summary)
            TimelineBars(state.simulationResult)
        }
        SimCard("Where this comes from") {
            Text(state.provenance, style = MaterialTheme.typography.bodyMedium)
            Text(String.format(Locale.US, "Similar alerts seen: %.0f", state.nEff),
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            TextButton(onClick = { viewModel.toggleTwinLab(!state.isTwinLabExpanded) }) {
                Text(if (state.isTwinLabExpanded) "Hide the maths" else "Show the maths")
            }
            if (state.isTwinLabExpanded) {
                if (state.isFailOpen) Text("Not available until the model has loaded.")
                else BayesianCurveCard(state.simulationResult.betaAlpha, state.simulationResult.betaBeta,
                    state.simulationResult.lognormMu, state.simulationResult.lognormSigma,
                    state.nEff, state.modelVersion, state.priorAlpha, state.priorBeta)
            }
        }
        Spacer(Modifier.height(84.dp))
    }
}

@Composable
private fun SimCard(title: String, content: @Composable ColumnScope.() -> Unit) {
    PastelSquircleCard {
        Text(title, style = MaterialTheme.typography.titleLarge)
        content()
    }
}
