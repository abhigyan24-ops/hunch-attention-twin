package com.dhyan.app.ui

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.dhyan.app.ui.settings.SettingsBottomSheet
import com.dhyan.app.ui.tabs.*
import com.dhyan.app.ui.components.FloatingCapsuleNavBar
import com.dhyan.app.ui.components.uiPrefs
import com.dhyan.app.R
import androidx.compose.ui.res.stringResource

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DhyanMainScreen() {
    var selectedTab by rememberSaveable { mutableIntStateOf(0) }
    var settingsOpen by rememberSaveable { mutableStateOf(false) }
    val context = androidx.compose.ui.platform.LocalContext.current
    val owner = context as androidx.lifecycle.ViewModelStoreOwner
    val provider = remember(owner) {
        val db = com.dhyan.app.data.DhyanDatabase.getInstance(context)
        val killSwitch = com.dhyan.app.actuator.KillSwitchController(
            com.dhyan.app.actuator.RoomHeldStore(db.heldNotifDao()),
            com.dhyan.app.actuator.release.WorkManagerReleaseJobScheduler(context),
            com.dhyan.app.DhyanApplication.notificationGateway
        )
        androidx.lifecycle.ViewModelProvider(owner, object : androidx.lifecycle.ViewModelProvider.Factory {
            @Suppress("UNCHECKED_CAST")
            override fun <T : androidx.lifecycle.ViewModel> create(modelClass: Class<T>): T {
                val model: androidx.lifecycle.ViewModel = when (modelClass) {
                    com.dhyan.app.ui.viewmodel.SimulateViewModel::class.java ->
                        com.dhyan.app.ui.viewmodel.SimulateViewModel(
                            db.appLabelDao(), ownStore = { com.dhyan.app.DhyanApplication.episodeRuntime?.store }
                        )
                    com.dhyan.app.ui.viewmodel.LiveDigestViewModel::class.java ->
                        com.dhyan.app.ui.viewmodel.LiveDigestViewModel(
                            db.heldNotifDao(), db.decisionDao(), db.feedbackDao(),
                            killSwitchController = killSwitch,
                            gateway = com.dhyan.app.DhyanApplication.notificationGateway,
                            appLabelDao = db.appLabelDao()
                        )
                    com.dhyan.app.ui.viewmodel.InsightsViewModel::class.java ->
                        com.dhyan.app.ui.viewmodel.InsightsViewModel(
                            db.decisionDao(), db.heldNotifDao(),
                            learned = { com.dhyan.app.DhyanApplication.episodeRuntime?.store }
                        )
                    com.dhyan.app.ui.viewmodel.SettingsViewModel::class.java ->
                        com.dhyan.app.ui.viewmodel.SettingsViewModel(
                            vipDao = db.vipDao(), settingsDao = db.settingsDao(),
                            killSwitchController = killSwitch, db = db,
                            salt = com.dhyan.app.ingest.SenderIdentity.salt(context),
                            digestPoster = com.dhyan.app.actuator.digest.AndroidDigestPoster(context),
                            syncManager = runCatching { com.dhyan.app.DhyanApplication.syncManager }.getOrNull()
                        )
                    else -> error("Unsupported Dhyan UI ViewModel")
                }
                return model as T
            }
        })
    }
    val simulate = remember(provider) { provider[com.dhyan.app.ui.viewmodel.SimulateViewModel::class.java] }
    val live = remember(provider) { provider[com.dhyan.app.ui.viewmodel.LiveDigestViewModel::class.java] }
    val insights = remember(provider) { provider[com.dhyan.app.ui.viewmodel.InsightsViewModel::class.java] }
    val settings = remember(provider) { provider[com.dhyan.app.ui.viewmodel.SettingsViewModel::class.java] }
    var welcomed by remember { mutableStateOf(uiPrefs(context).getBoolean("welcomed", false)) }
    if (!welcomed) {
        WelcomeScreen {
            uiPrefs(context).edit().putBoolean("welcomed", true).apply()
            welcomed = true
        }
        return
    }
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                title = { Column {
                    Text(stringResource(R.string.app_name), style = MaterialTheme.typography.titleLarge)
                    Text(greeting(java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY)),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                } },
                actions = {
                    TextButton(onClick = { settingsOpen = true }) { Text("Settings") }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.background)
            )
        },
        bottomBar = {
            Box(Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 20.dp, vertical = 12.dp),
                contentAlignment = androidx.compose.ui.Alignment.Center) {
                FloatingCapsuleNavBar(selectedTab, { selectedTab = it })
            }
        }
    ) { insets ->
        Box(Modifier.fillMaxSize().padding(insets)) {
            when (selectedTab) {
                0 -> LiveDigestTab(viewModel = live)
                1 -> InsightsTab(viewModel = insights)
                else -> SimulateTab(viewModel = simulate)
            }
        }
    }
    if (settingsOpen) SettingsBottomSheet(viewModel = settings, onDismiss = { settingsOpen = false })
}

internal fun greeting(hour: Int): String = when (hour) {
    in 5..11 -> "Good morning"
    in 12..16 -> "Good afternoon"
    in 17..21 -> "Good evening"
    else -> "Late night. Be kind to yourself."
}
