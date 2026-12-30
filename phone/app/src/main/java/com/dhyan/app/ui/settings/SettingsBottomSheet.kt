package com.dhyan.app.ui.settings

import kotlinx.coroutines.launch
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import com.dhyan.app.sync.PairingLink
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.material3.MaterialTheme
import com.dhyan.app.helpers.Helper
import com.dhyan.app.helpers.SmartHelpers
import com.dhyan.app.BuildConfig
import com.dhyan.app.sync.LaptopFinder
import com.dhyan.app.sync.RelayEndpoint
import com.dhyan.app.vault.RecoveryVaultControls
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.dhyan.app.twin.decision.PolicyMode
import com.dhyan.app.collectors.A11yCollector
import com.dhyan.app.ui.components.ContextChip
import com.dhyan.app.ui.model.UserSettings
import com.dhyan.app.ui.viewmodel.sendTestAlert
import com.dhyan.app.ui.components.*
import com.dhyan.app.ui.viewmodel.SettingsViewModel
import java.util.Locale
import com.dhyan.app.ui.brand.HunchBrand
import com.dhyan.app.R
import androidx.compose.ui.res.stringResource

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun SettingsBottomSheet(viewModel: SettingsViewModel, onDismiss: () -> Unit) {
    val state by viewModel.uiState.collectAsState()
    val context = LocalContext.current
    var permissionDisclosure by remember { mutableStateOf(false) }
    if (permissionDisclosure) {
        com.dhyan.app.onboarding.ProgressiveTrustDialog(
            capability = com.dhyan.app.onboarding.TrustCapability.ADVANCED_CONTEXT,
            onDismiss = { permissionDisclosure = false },
            onSettingsReturned = { permissionDisclosure = false },
        )
    }
    var contact by remember { mutableStateOf("") }
    var advanced by remember { mutableStateOf(false) }
    var trusted by remember { mutableStateOf(false) }
    var showResetDialog by remember { mutableStateOf(false) }

    if (state.showLiveConfirmDialog) AlertDialog(
        onDismissRequest = viewModel::dismissLiveDialog,
        title = { Text("Enable live holds?") },
        text = { Text("Live mode may hold alerts even outside a focus session. Try Dry run first to see what it would do.") },
        confirmButton = { Button(shape = MaterialTheme.shapes.small, onClick = viewModel::confirmLiveMode) { Text("Enable live") } },
        dismissButton = { TextButton(onClick = viewModel::dismissLiveDialog) { Text("Keep current mode") } }
    )

    if (showResetDialog) AlertDialog(
        onDismissRequest = { showResetDialog = false },
        title = { Text("Delete everything?") },
        text = { Text("Alerts still waiting are shown first. Then Hunch deletes its history, trusted senders, parked thoughts, what it learned and the laptop pairing from this phone. This cannot be undone. Your settings stay as they are, and the laptop keeps its own data.") },
        confirmButton = {
            Button(
                shape = MaterialTheme.shapes.small, onClick = {
                    viewModel.wipeAndResetMyData(context)
                    showResetDialog = false
                },
                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error)
            ) {
                Text("Delete everything")
            }
        },
        dismissButton = {
            TextButton(onClick = { showResetDialog = false }) {
                Text("Cancel")
            }
        }
    )

    ModalBottomSheet(onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.background) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp),
            verticalArrangement = Arrangement.spacedBy(24.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Settings", style = MaterialTheme.typography.headlineMedium)
                TextButton(onClick = onDismiss) { Text("Done") }
            }
            SettingsCard("Outside focus sessions") {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    PolicyMode.entries.forEach { mode ->
                        ContextChip(modeLabel(mode), state.settings.mode == mode,
                            { viewModel.requestModeChange(mode) })
                    }
                }
                Text("A focus session always holds alerts. This is about the rest of the day. Off: show everything. Dry run: show everything, and record what Hunch would have held. Live: let Hunch hold costly alerts.",
                    style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                SettingSwitch("Stop all holding", "Brings back every held alert and holds nothing, even in a session.",
                    state.settings.killSwitch) { viewModel.toggleKillSwitch() }
            }
            SettingsCard("Distracting apps") {
                var shield by remember { mutableStateOf(A11yCollector.focusShieldEnabled) }
                var brake by remember { mutableStateOf(A11yCollector.doomscrollBrakeEnabled) }
                var bedtime by remember { mutableStateOf(A11yCollector.bedtimeGuardianEnabled) }
                SettingSwitch("Block during sessions", "Social, video and game apps stay closed until the session ends.", shield) {
                    shield = it
                    A11yCollector.focusShieldEnabled = it
                    UserSettings.saveShield(context)
                }
                SettingSwitch("Interrupt long scrolling", "A short vibration after 8 minutes in a feed, and a pause screen after 15.", brake) {
                    brake = it
                    A11yCollector.doomscrollBrakeEnabled = it
                    UserSettings.saveShield(context)
                }
                SettingSwitch("Shorter limit at bedtime", "4 and 8 minutes instead, during your bedtime schedule.", bedtime) {
                    bedtime = it
                    A11yCollector.bedtimeGuardianEnabled = it
                    UserSettings.saveShield(context)
                }
                if (A11yCollector.isServiceConnected) {
                    Text("Phone, clock, calculator and code apps are never blocked.",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else {
                    Text("These need the accessibility service, which is off.", style = MaterialTheme.typography.bodyMedium)
                    OutlinedButton(shape = MaterialTheme.shapes.small, onClick = { permissionDisclosure = true }) { Text("Turn it on") }
                }
            }
            SettingsCard("Helpers") {
                Helper.entries.forEach { helper ->
                    var on by remember { mutableStateOf(SmartHelpers.enabled(context, helper)) }
                    SettingSwitch(helper.title, helper.description, on) {
                        on = it
                        SmartHelpers.setEnabled(context, helper, it)
                    }
                }
                Text("Hunch stays quiet while you are on a call.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            SettingsCard("Break times") {
                Text("Outside sessions, alerts kept for a break come back at these intervals.",
                    style = MaterialTheme.typography.bodyMedium)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    (listOf(15, 30, 45, 60, com.dhyan.app.twin.decision.PolicyDefaults.DIGEST_INTERVAL_MIN) +
                        state.settings.digestIntervalMin).distinct().sorted().forEach { minutes ->
                        ContextChip("$minutes min", state.settings.digestIntervalMin == minutes,
                            { viewModel.setDigestIntervalMin(minutes) })
                    }
                }
            }
            CrossDeviceSyncSection(viewModel)
            SettingsCard("Trusted senders · ${state.vipHashes.size}") {
                Text("Messages from these people are never held. Type the name as it appears on the notification. Only a scrambled code of it is stored, not the name.",
                    style = MaterialTheme.typography.bodyMedium)
                TextButton(onClick = { trusted = !trusted }) { Text(if (trusted) "Hide" else "Manage") }
                if (trusted) {
                    OutlinedTextField(contact, { contact = it }, label = { Text("Name") },
                        modifier = Modifier.fillMaxWidth(), singleLine = true)
                    Button(enabled = contact.isNotBlank(), onClick = {
                        viewModel.addVipSender(contact)
                        contact = ""
                    }) { Text("Add trusted sender") }
                    state.vipHashes.forEachIndexed { index, hash ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Trusted sender ${index + 1}", Modifier.weight(1f),
                                style = MaterialTheme.typography.bodyLarge)
                            TextButton(onClick = { viewModel.removeVipSender(hash) }) { Text("Remove") }
                        }
                    }
                }
            }
            SettingsCard("Bedtime recovery file") { RecoveryVaultControls() }
            SettingsCard("Your data") {
                Text("Everything Hunch knows is stored on this phone, and on your laptop if you paired one.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                OutlinedButton(
                    shape = MaterialTheme.shapes.small, onClick = { showResetDialog = true },
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error)
                ) {
                    Text("Delete everything on this phone")
                }
            }
            TextButton(onClick = { advanced = !advanced }) { Text(if (advanced) "Hide advanced settings" else "Advanced settings") }
            if (advanced) SettingsCard("Advanced") {
                Text(String.format(Locale.US, "How careful to be before holding: %.1f", state.settings.kappaDPerHour))
                Slider(state.settings.kappaDPerHour.toFloat(),
                    { viewModel.setCautionMultiplier(it.toDouble()) }, valueRange = .5f..5f)
                SettingSwitch("Random checks", String.format(Locale.US,
                    "In Live mode, shows about %.0f%% of alerts it would hold, to check the model is right.", state.settings.epsilon * 100),
                    state.settings.explorationEnabled, viewModel::setExplorationEnabled)
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                Text("Test alert", style = MaterialTheme.typography.titleMedium)
                Text("Start a focus session, then send one. It should wait in the Focus tab until the session ends.",
                    style = MaterialTheme.typography.bodySmall)
                OutlinedButton(shape = MaterialTheme.shapes.small, onClick = { sendTestAlert(context) }) { Text("Send test alert") }
            }
            SettingsCard(stringResource(R.string.about_title)) {
                Text(HunchBrand.PRODUCT_NAME, style = MaterialTheme.typography.titleMedium)
                Text(stringResource(R.string.brand_descriptor), style = MaterialTheme.typography.bodyMedium)
                Spacer(Modifier.height(8.dp))
                Text(stringResource(R.string.brand_tagline), style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(4.dp))
                Text(stringResource(R.string.brand_disclaimer), style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CrossDeviceSyncSection(viewModel: SettingsViewModel) {
    val status by viewModel.syncStatus.collectAsState()
    val relay by viewModel.relayUrl.collectAsState()
    val paired by viewModel.hasStoredCredentials.collectAsState()
    val session by viewModel.activeDeclaredSession.collectAsState()
    val commands by viewModel.recentCommands.collectAsState()
    // The loopback default is only useful to developers.
    var url by remember(relay) {
        mutableStateOf(if (relay.startsWith("ws://127.") || relay.startsWith("ws://10.0.2.2")) "" else RelayEndpoint.forDisplay(relay))
    }
    var code by remember { mutableStateOf("") }
    var typed by remember { mutableStateOf(false) }
    var found by remember { mutableStateOf(false) }
    var unpair by remember { mutableStateOf(false) }
    var details by remember { mutableStateOf(false) }
    if (unpair) AlertDialog(onDismissRequest = { unpair = false }, title = { Text("Unpair laptop?") },
        text = { Text("Stored pairing credentials and session keys will be cleared.") },
        confirmButton = { TextButton(onClick = { viewModel.unpair(); unpair = false }) { Text("Unpair") } },
        dismissButton = { TextButton(onClick = { unpair = false }) { Text("Cancel") } })
    SettingsCard("Laptop companion") {
        StatusPillBadge(if (status is SyncUiStatus.Connected) "Connected" else "Laptop sync",
            active = status is SyncUiStatus.Connected)
        Text(status.description(), style = MaterialTheme.typography.bodyLarge)
        val sas = status as? SyncUiStatus.SasVerification
        if (sas != null) {
            Text("Compare this code on both devices", style = MaterialTheme.typography.titleSmall)
            Text(sas.sasDigits.replace(" ", "").chunked(3).joinToString(" "), style = MaterialTheme.typography.headlineLarge)
            Text("Confirm only if both codes match.", style = MaterialTheme.typography.bodyMedium)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(shape = MaterialTheme.shapes.small, onClick = viewModel::rejectSas) { Text("Codes differ") }
                Button(shape = MaterialTheme.shapes.small, onClick = viewModel::confirmSas) { Text("Codes match") }
            }
        }
        val pairingActive = status is SyncUiStatus.Joining || status is SyncUiStatus.WaitingOffer ||
            status is SyncUiStatus.SasVerification || status is SyncUiStatus.Paired ||
            status is SyncUiStatus.Connecting || status is SyncUiStatus.Connected || status is SyncUiStatus.Unsynced
        var showPairingSheet by remember { mutableStateOf(false) }
        if (!paired && !pairingActive) {
            TextButton(onClick = { showPairingSheet = !showPairingSheet }) {
                Text(if (showPairingSheet) "Hide" else "Pair a laptop")
            }
            if (showPairingSheet) {
                // Nobody has to type an address: ask the Wi-Fi until the laptop that is waiting answers.
                LaunchedEffect(Unit) {
                    found = false
                    while (!found && !typed) {
                        val answer = LaptopFinder.findForPairing()
                        if (answer != null && !typed) {
                            url = LaptopFinder.fill(url, typed, answer)
                            found = true
                        } else {
                            kotlinx.coroutines.delay(2_000)
                        }
                    }
                }
                val context = LocalContext.current
                val scope = rememberCoroutineScope()
                var scanProblem by remember { mutableStateOf<String?>(null) }
                Button(
                    modifier = Modifier.fillMaxWidth(),
                    onClick = {
                        scanProblem = null
                        GmsBarcodeScanning.getClient(context).startScan()
                            .addOnSuccessListener { barcode ->
                                val link = PairingLink.parse(barcode.rawValue.orEmpty(), BuildConfig.DEBUG)
                                if (link == null) {
                                    scanProblem = "That is not a Hunch pairing code."
                                } else {
                                    scope.launch {
                                        val target = link.reachableRelay()
                                        url = RelayEndpoint.forDisplay(target)
                                        typed = true
                                        viewModel.startPairing(link.code, target)
                                    }
                                }
                            }
                            .addOnFailureListener { scanProblem = "The scanner could not open. Type the details below instead." }
                    },
                ) { Text("Scan QR code") }
                scanProblem?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
                Text("On the laptop, open Connect and choose Pair a phone.", style = MaterialTheme.typography.bodyMedium)
                Text("Or type it in", style = MaterialTheme.typography.titleSmall)
                Text(
                    when {
                        found && !typed -> "Found the laptop. Enter the code it shows."
                        url.isBlank() -> "Looking for your laptop..."
                        else -> "Enter the code the laptop shows."
                    },
                )
                OutlinedTextField(url, { url = it; typed = true }, label = { Text("Laptop address, filled in when found") },
                    modifier = Modifier.fillMaxWidth(), singleLine = true)
                OutlinedTextField(code, { if (it.length <= 6) code = it.uppercase(Locale.ROOT) },
                    label = { Text("Six-character pairing code") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                val target = RelayEndpoint.fromInput(url)
                Button(modifier = Modifier.fillMaxWidth(),
                    enabled = code.length == 6 && RelayEndpoint.isAllowed(target, BuildConfig.DEBUG),
                    onClick = { viewModel.startPairing(code.trim(), target); code = "" }) { Text("Pair laptop") }
            }
        }
        if (paired) TextButton(onClick = { unpair = true }) { Text("Unpair laptop") }
        session?.let { active ->
            Text("Focus session", style = MaterialTheme.typography.titleMedium)
            Text("${active.task.wire} · ${active.plannedMin.toInt()} min planned${if (active.strict) " · strict" else ""}",
                style = MaterialTheme.typography.bodyMedium)
        }
        TextButton(onClick = { details = !details }) { Text(if (details) "Hide details" else "Connection details") }
        if (details) {
            if (paired) {
                OutlinedTextField(url, { url = it }, label = { Text("Laptop address") },
                    modifier = Modifier.fillMaxWidth(), singleLine = true)
                val target = RelayEndpoint.fromInput(url)
                TextButton(enabled = target != relay && RelayEndpoint.isAllowed(target, BuildConfig.DEBUG),
                    onClick = { viewModel.changeRelayUrl(target) }) { Text("Use this address") }
            } else {
                Text(relay, style = MaterialTheme.typography.bodySmall)
            }
            (status as? SyncUiStatus.Connected)?.let { Text("Last event received: ${it.peerLastSeq}", style = MaterialTheme.typography.bodySmall) }
            Text("Recent remote commands", style = MaterialTheme.typography.titleSmall)
            if (commands.isEmpty()) Text("No remote commands received.", style = MaterialTheme.typography.bodySmall)
            commands.forEach { command ->
                Text("${command.action} · ${command.status}", style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

@Composable
private fun SettingSwitch(title: String, description: String, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(title, style = MaterialTheme.typography.titleMedium)
            Text(description, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Switch(checked, onCheckedChange)
    }
}

@Composable
private fun SettingsCard(title: String, content: @Composable ColumnScope.() -> Unit) {
    PastelSquircleCard {
        Text(title, style = MaterialTheme.typography.titleLarge)
        content()
    }
}

private fun modeLabel(mode: PolicyMode): String = when (mode) {
    PolicyMode.OFF -> "Off"
    PolicyMode.DRY_RUN -> "Dry run"
    PolicyMode.LIVE -> "Live"
}
