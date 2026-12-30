package com.dhyan.app.ui.tabs

import androidx.compose.ui.semantics.clearAndSetSemantics
import android.app.AppOpsManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Process
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Surface
import androidx.compose.ui.semantics.Role
import com.dhyan.app.ui.model.HunchMode
import com.dhyan.app.ui.model.ModeChoice
import com.dhyan.app.ui.theme.LocalLamp
import com.dhyan.app.ui.components.DailyGoalCard
import com.dhyan.app.ui.components.PipSky
import com.dhyan.app.ui.components.Sky
import com.dhyan.app.ui.components.pastelSurface
import com.dhyan.app.ui.pet.PetEmotion
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.app.NotificationManagerCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.dhyan.app.collectors.A11yCollector
import com.dhyan.app.onboarding.ProgressiveTrustDialog
import com.dhyan.app.onboarding.ProgressiveTrustManager
import com.dhyan.app.onboarding.TrustCapability
import com.dhyan.app.privacy.LedgerSnapshot
import com.dhyan.app.privacy.PrivacyLedgerManager
import com.dhyan.app.safety.HoldPolicy
import com.dhyan.app.twin.decision.PolicyMode
import com.dhyan.app.twin.model.FocusState
import com.dhyan.app.ui.components.ContextChip
import com.dhyan.app.ui.components.FocusRing
import com.dhyan.app.ui.components.HunchUpdateCard
import com.dhyan.app.ui.components.PastelSquircleCard
import com.dhyan.app.ui.components.PastelTone
import com.dhyan.app.ui.components.PocketParkCard
import com.dhyan.app.ui.components.StatusPillBadge
import com.dhyan.app.ui.components.StudyPassCard
import com.dhyan.app.ui.model.AttentionState
import com.dhyan.app.ui.viewmodel.LiveDecisionItemUi
import com.dhyan.app.ui.viewmodel.LiveDigestUiState
import com.dhyan.app.ui.viewmodel.LiveDigestViewModel
import com.dhyan.app.ui.viewmodel.LiveHeldItemUi
import com.dhyan.app.wellbeing.BedtimeSettingsCard
import kotlinx.coroutines.delay

/** The Focus tab: start a session, see what is waiting, and what today looked like. */
@Composable
fun LiveDigestTab(viewModel: LiveDigestViewModel, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val uiState by viewModel.uiState.collectAsState()
    val message by viewModel.message.collectAsState()
    val ledger = remember(context) { PrivacyLedgerManager.getInstance(context) }
    val today by ledger.snapshot.collectAsState()
    LaunchedEffect(ledger) { ledger.refresh() }

    message?.let {
        AlertDialog(
            onDismissRequest = viewModel::clearMessage,
            confirmButton = { TextButton(onClick = viewModel::clearMessage) { Text("OK") } },
            text = { Text(it) }
        )
    }
    LiveDigestContent(
        uiState = uiState,
        today = today,
        onShowNow = viewModel::showNow,
        onMarkImportant = viewModel::markImportant,
        onMarkNoise = viewModel::markNoise,
        onReleaseAll = viewModel::releaseAll,
        onToggleKillSwitch = viewModel::toggleKillSwitch,
        onStartFocusSession = { min, task -> viewModel.startFocusSession(min, task) },
        onEndFocusSession = viewModel::endFocusSession,
        onForgetToday = { viewModel.forgetToday(context) },
        modifier = modifier
    )
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LiveDigestContent(
    uiState: LiveDigestUiState,
    today: LedgerSnapshot,
    onShowNow: (String) -> Unit,
    onMarkImportant: (String, Long) -> Unit,
    onMarkNoise: (String, Long) -> Unit,
    onReleaseAll: () -> Unit,
    onToggleKillSwitch: () -> Unit,
    onStartFocusSession: (Double, String) -> Unit,
    onEndFocusSession: () -> Unit,
    onForgetToday: () -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val trustManager = remember(context) { ProgressiveTrustManager(context) }
    var trustPrompt by rememberSaveable { mutableStateOf<TrustCapability?>(null) }
    var trustStatus by remember { mutableStateOf(trustManager.status()) }
    var dndAccess by remember { mutableStateOf(hasDndAccess(context)) }
    var blockerOn by remember { mutableStateOf(A11yCollector.isServiceConnected) }
    var nowMs by remember { mutableLongStateOf(System.currentTimeMillis()) }

    // Access can only change in Android's settings, so check it when the user comes back.
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                trustStatus = trustManager.status()
                dndAccess = hasDndAccess(context)
                blockerOn = A11yCollector.isServiceConnected
                nowMs = System.currentTimeMillis()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    // The clock on this screen only needs seconds while something is counting down.
    val counting = uiState.contextSnapshot?.declaredSession != null || uiState.heldQueue.isNotEmpty()
    LaunchedEffect(counting) {
        while (true) {
            nowMs = System.currentTimeMillis()
            delay(if (counting) 1_000L else 30_000L)
        }
    }

    trustPrompt?.let { capability ->
        ProgressiveTrustDialog(
            capability = capability,
            onDismiss = {
                trustManager.recordDismissal(capability)
                trustPrompt = null
            },
            onSettingsReturned = {
                trustStatus = trustManager.status()
                if (trustStatus.isGranted(capability)) trustPrompt = null
            },
        )
    }

    Column(
        modifier = modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        val session = uiState.contextSnapshot?.declaredSession
        val sessionEndMs = HoldPolicy.activeSessionEndMs(session, nowMs)

        if (session != null && sessionEndMs != null) {
            RunningSessionCard(
                task = session.task.wire,
                secondsLeft = (sessionEndMs - nowMs) / 1000L,
                progress = ((nowMs - session.startedTs) / (session.plannedMin * 60_000.0)).toFloat(),
                blockerOn = blockerOn,
                canHold = trustStatus.notificationAccess && !uiState.killSwitchActive,
                onTurnOnBlocking = { trustPrompt = TrustCapability.ADVANCED_CONTEXT },
                onEnd = onEndFocusSession
            )
        } else {
            PipSky(PetEmotion.CURIOUS) {
                Text("Ready when you are", style = MaterialTheme.typography.titleLarge)
                Text("Start a session when you want quiet.", style = MaterialTheme.typography.bodyMedium, color = Sky.Muted)
            }
            ModeCard()
            StartSessionCard(onStartFocusSession)
        }

        if (uiState.loaded) HeldAlertsCard(uiState, nowMs, onReleaseAll, onToggleKillSwitch, onShowNow, onMarkImportant, onMarkNoise)

        if (!trustStatus.notificationAccess || !trustStatus.usageAccess || !dndAccess || !blockerOn) {
            PastelSquircleCard {
                Text("Finish setting up", style = MaterialTheme.typography.titleMedium)
                Text("Each one is optional. Hunch explains what it can see before Android asks you.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                    SetupChip("Hold alerts", trustStatus.notificationAccess) { trustPrompt = TrustCapability.QUIET_FOCUS }
                    SetupChip("Block apps", blockerOn) { trustPrompt = TrustCapability.ADVANCED_CONTEXT }
                    SetupChip("Find my bedtime", trustStatus.usageAccess) { trustPrompt = TrustCapability.BEDTIME }
                    SetupChip("Silence sounds", dndAccess) {
                        context.startActivity(Intent(android.provider.Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    }
                }
            }
        }

        DailyGoalCard(today.focusMinutes)

        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            TodayNumber("${today.notificationsHeld}", if (today.notificationsHeld == 1) "alert held" else "alerts held", PastelTone.SKY, Modifier.weight(1f))
            TodayNumber("${today.appsBlocked}", "apps blocked", PastelTone.LAVENDER, Modifier.weight(1f))
            TodayNumber("${today.scrollsInterrupted}", "scrolls stopped", PastelTone.SAND, Modifier.weight(1f))
        }

        PocketParkCard()
        StudyPassCard()
        BedtimeSettingsCard()
        LaptopCard(uiState)
        DecisionsCard(uiState.decisionFeed)
        PrivacyCard(today, onForgetToday)
        HunchUpdateCard()
        Spacer(Modifier.height(84.dp))
    }
}

@Composable
private fun RunningSessionCard(
    task: String, secondsLeft: Long, progress: Float, blockerOn: Boolean, canHold: Boolean,
    onTurnOnBlocking: () -> Unit, onEnd: () -> Unit
) {
    PipSky(PetEmotion.FOCUSED, progress = progress) {
        Text(String.format(java.util.Locale.US, "%d:%02d", secondsLeft / 60, secondsLeft % 60),
            style = MaterialTheme.typography.displayLarge)
        Text("${task.replaceFirstChar { it.uppercase() }} session", style = MaterialTheme.typography.titleLarge)
        Text(
            if (canHold) "Alerts wait until the session ends. Calls, codes and trusted senders still come through."
            else "The timer is running, but alerts are not being held.",
            style = MaterialTheme.typography.bodyMedium, color = Sky.Muted
        )
        if (!blockerOn) TextButton(onClick = onTurnOnBlocking,
            colors = ButtonDefaults.textButtonColors(contentColor = LocalLamp.current)) { Text("Also block distracting apps") }
        OutlinedButton(shape = MaterialTheme.shapes.small, onClick = onEnd, modifier = Modifier.fillMaxWidth(),
            colors = ButtonDefaults.outlinedButtonColors(contentColor = Sky.Text),
            border = BorderStroke(1.dp, Sky.Text.copy(alpha = .35f))) { Text("End session") }
    }
}

private val TASKS = listOf(
    Triple("coding", "Coding", PastelTone.SAGE),
    Triple("studying", "Studying", PastelTone.LAVENDER),
    Triple("writing", "Writing", PastelTone.SAND)
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun StartSessionCard(onStart: (Double, String) -> Unit) {
    var minutes by rememberSaveable { mutableIntStateOf(25) }
    var task by rememberSaveable { mutableStateOf("coding") }
    val modeMinutes = ModeChoice.active(task).minutes
    var appliedMinutes by rememberSaveable { mutableIntStateOf(0) }
    // A mode sets the length when it changes; the length stays yours to change after that.
    LaunchedEffect(modeMinutes) {
        if ((modeMinutes ?: 25) != appliedMinutes) {
            if (appliedMinutes != 0 || modeMinutes != null) minutes = modeMinutes ?: 25
            appliedMinutes = modeMinutes ?: 25
        }
    }
    PastelSquircleCard {
        Text("What are you working on?", style = MaterialTheme.typography.titleLarge)
        // Tasks read like a command menu: the chosen row carries the prompt mark.
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            TASKS.forEach { (wire, label, _) ->
                val selected = task == wire
                Surface(
                    Modifier.fillMaxWidth().heightIn(min = 48.dp)
                        .selectable(selected, role = Role.RadioButton, onClick = { task = wire }),
                    shape = MaterialTheme.shapes.small,
                    color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
                    contentColor = if (selected) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface,
                    border = if (selected) BorderStroke(1.dp, MaterialTheme.colorScheme.primary) else null
                ) {
                    Row(Modifier.padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(if (selected) ">" else " ", Modifier.clearAndSetSemantics {}, style = MaterialTheme.typography.titleSmall)
                        Text(label, Modifier.padding(start = 10.dp), style = MaterialTheme.typography.titleSmall)
                    }
                }
            }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            (if (modeMinutes == 90) listOf(25, 45, 60, 90) else listOf(15, 25, 45, 60)).forEach { option ->
                val selected = minutes == option
                Surface(
                    Modifier.weight(1f).heightIn(min = 48.dp)
                        .selectable(selected, role = Role.RadioButton, onClick = { minutes = option }),
                    shape = RoundedCornerShape(4.dp),
                    color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerHigh,
                    contentColor = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface
                ) {
                    Box(contentAlignment = Alignment.Center) { Text("$option min", style = MaterialTheme.typography.labelLarge) }
                }
            }
        }
        Button(shape = MaterialTheme.shapes.small, onClick = { onStart(minutes.toDouble(), task) }, modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp)) {
            Text("Start $minutes minutes")
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ModeCard() {
    val context = LocalContext.current
    val selected = ModeChoice.selected
    PastelSquircleCard {
        Text("Mode", style = MaterialTheme.typography.titleMedium)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            HunchMode.entries.forEach { mode ->
                val on = selected == mode
                Surface(
                    Modifier.heightIn(min = 48.dp).selectable(on, role = Role.RadioButton) { ModeChoice.select(context, mode) },
                    shape = MaterialTheme.shapes.small,
                    color = if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerHigh,
                    contentColor = if (on) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface
                ) {
                    Box(Modifier.padding(horizontal = 12.dp), contentAlignment = Alignment.Center) {
                        Text(mode.label, style = MaterialTheme.typography.labelLarge)
                    }
                }
            }
        }
        Text(selected.blurb, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun SetupChip(label: String, done: Boolean, onClick: () -> Unit) {
    ContextChip(if (done) "$label \u2713" else label, done, onClick)
}

@Composable
private fun TodayNumber(value: String, label: String, tone: PastelTone, modifier: Modifier) {
    Surface(modifier, shape = RoundedCornerShape(6.dp), color = pastelSurface(tone)) {
        Column(Modifier.padding(14.dp)) {
            Text(value, style = MaterialTheme.typography.headlineMedium)
            Text(label, style = MaterialTheme.typography.bodySmall)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun HeldAlertsCard(
    uiState: LiveDigestUiState,
    nowMs: Long,
    onReleaseAll: () -> Unit,
    onToggleKillSwitch: () -> Unit,
    onShowNow: (String) -> Unit,
    onMarkImportant: (String, Long) -> Unit,
    onMarkNoise: (String, Long) -> Unit
) {
    val context = LocalContext.current
    PastelSquircleCard(tone = PastelTone.SKY) {
        Text(
            when (val count = uiState.heldQueue.size) {
                0 -> "No alerts waiting"
                1 -> "1 alert waiting"
                else -> "$count alerts waiting"
            },
            style = MaterialTheme.typography.titleLarge
        )
        Text(
            when {
                uiState.killSwitchActive -> "Holding is stopped. Every alert arrives normally."
                uiState.mode == PolicyMode.LIVE -> "Live: Hunch may also hold an alert outside a session when it predicts a costly interruption."
                uiState.mode == PolicyMode.DRY_RUN -> "Dry run: alerts are held only during a session. Outside one, Hunch just records what it would have done."
                else -> "Alerts are held only during a focus session. You can change this in Settings."
            },
            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        if (uiState.heldQueue.isNotEmpty()) {
            Button(shape = MaterialTheme.shapes.small, onClick = onReleaseAll, modifier = Modifier.fillMaxWidth()) { Text("Bring all back") }
        }
        uiState.heldQueue.forEach { item ->
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            Text(item.appLabel ?: readable(item.appCat), style = MaterialTheme.typography.titleMedium)
            Text(item.waitText(nowMs), style = MaterialTheme.typography.bodySmall)
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(shape = MaterialTheme.shapes.small, onClick = { onShowNow(item.keyHash) }) { Text("Show now") }
                val launch = remember(item.packageName) {
                    item.packageName?.let { context.packageManager.getLaunchIntentForPackage(it) }
                }
                if (launch != null) TextButton(onClick = {
                    onShowNow(item.keyHash)
                    context.startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                }) { Text("Open app") }
                uiState.decisionFeed.firstOrNull { it.keyHash == item.keyHash }?.let { record ->
                    TextButton(onClick = { onMarkImportant(item.keyHash, record.id) }) { Text("Was important") }
                    TextButton(onClick = { onMarkNoise(item.keyHash, record.id) }) { Text("Was noise") }
                }
            }
        }
        TextButton(onClick = onToggleKillSwitch) {
            Text(if (uiState.killSwitchActive) "Allow holding again" else "Stop all holding")
        }
    }
}

@Composable
private fun LaptopCard(uiState: LiveDigestUiState) {
    val snapshot = uiState.contextSnapshot
    PastelSquircleCard {
        Text("Laptop", style = MaterialTheme.typography.titleMedium)
        if (uiState.laptopAvailability != "Live companion" || snapshot == null) {
            Text(if (uiState.laptopAvailability == "No laptop data") "Not paired. Pair it in Settings to share focus sessions."
                else uiState.laptopAvailability, style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
        } else {
            val attention = when (snapshot.focusState) {
                FocusState.DEEP_FOCUS -> AttentionState.DEEP_FOCUS
                FocusState.WORKING -> AttentionState.WORKING
                FocusState.DRIFTING -> AttentionState.DRIFTING
                FocusState.DISTRACTED -> AttentionState.DISTRACTED
                FocusState.RECOVERING -> AttentionState.RECOVERING
                FocusState.BREAK -> AttentionState.FATIGUED
            }
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                FocusRing(attention, snapshot.minutesInState.toInt(),
                    stateLabel = if (snapshot.focusState == FocusState.BREAK) "Break" else attention.label)
            }
        }
    }
}

@Composable
private fun DecisionsCard(feed: List<LiveDecisionItemUi>) {
    var open by rememberSaveable { mutableStateOf(false) }
    PastelSquircleCard {
        Text("What Hunch decided", style = MaterialTheme.typography.titleMedium)
        if (feed.isEmpty()) {
            Text("Nothing yet. Decisions appear here once alerts start arriving.",
                style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            return@PastelSquircleCard
        }
        feed.take(if (open) feed.size else 3).forEach { record ->
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            Text("${decisionTitle(record)}, ${record.timestampAgo}", style = MaterialTheme.typography.titleSmall)
            Text(decisionReason(record), style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        if (feed.size > 3) TextButton(onClick = { open = !open }) {
            Text(if (open) "Show fewer" else "Show all ${feed.size}")
        }
    }
}

/** What really happened to the alert, which can differ from what the model suggested. */
internal fun decisionTitle(record: LiveDecisionItemUi): String = when {
    record.actuationStatus == "HELD" || record.actuationStatus == "SNOOZED" -> "Held"
    record.actuationStatus == "RELEASED" -> "Held, then shown"
    record.actuationStatus == "FAILED_OPEN" -> "Shown, because holding failed"
    record.action == "ALLOW" -> "Shown"
    else -> "Shown, but Hunch would have held it"
}

internal fun decisionReason(record: LiveDecisionItemUi): String {
    record.safetyReason?.let { return "Never held: ${readable(it).lowercase()}." }
    return when (record.reasonCode) {
        "mode_off" -> "Hunch is off outside sessions."
        "kill_switch" -> "Holding was stopped."
        "high_importance" -> "It looked important."
        "low_evidence" -> "Not enough evidence yet."
        "explored" -> "A random check, so the model can learn."
        "test_interception" -> "Test alert."
        "cost_selected" -> record.deltaLMean
            ?.let { String.format(java.util.Locale.US, "Predicted difference: %.1f minutes of focus.", it) }
            ?: "Based on the predicted cost."
        else -> "Not enough information, so it was let through."
    }
}

internal fun readable(token: String): String =
    token.replace('_', ' ').replaceFirstChar { it.uppercase() }

@Composable
private fun PrivacyCard(today: LedgerSnapshot, onForgetToday: () -> Unit) {
    var confirming by remember { mutableStateOf(false) }
    if (confirming) AlertDialog(
        onDismissRequest = { confirming = false },
        title = { Text("Forget today?") },
        text = { Text("Deletes today's activity, decisions and counts from this phone. Alerts still waiting are kept, and so is what the model already learned.") },
        confirmButton = { TextButton(onClick = { confirming = false; onForgetToday() }) { Text("Forget today") } },
        dismissButton = { TextButton(onClick = { confirming = false }) { Text("Cancel") } }
    )
    PastelSquircleCard {
        Text("Privacy", style = MaterialTheme.typography.titleMedium)
        Text("Today Hunch noticed ${today.appTransitions} app switches and let ${today.codesPassed} codes through. " +
            "It stores the app category and time, never the text of a notification or anything you type.",
            style = MaterialTheme.typography.bodyMedium)
        OutlinedButton(shape = MaterialTheme.shapes.small, onClick = { confirming = true }) { Text("Forget today") }
    }
}

fun hasNotificationAccess(context: Context): Boolean {
    return NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
}

fun hasDndAccess(context: Context): Boolean {
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
    return nm?.isNotificationPolicyAccessGranted == true
}

fun hasUsageAccess(context: Context): Boolean {
    val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    } else {
        @Suppress("DEPRECATION")
        appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    }
    return mode == AppOpsManager.MODE_ALLOWED
}
