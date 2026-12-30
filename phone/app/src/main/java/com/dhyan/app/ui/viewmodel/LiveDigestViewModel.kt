package com.dhyan.app.ui.viewmodel

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.dhyan.app.actuator.Clock
import com.dhyan.app.actuator.HeldReleaser
import com.dhyan.app.actuator.KillSwitchController
import com.dhyan.app.actuator.NotificationGateway
import com.dhyan.app.actuator.RoomHeldStore
import com.dhyan.app.data.AppLabelDao
import com.dhyan.app.data.AppLabelEntity
import com.dhyan.app.data.DhyanDatabase
import com.dhyan.app.privacy.PrivacyLedgerManager
import com.dhyan.app.util.LogicalDayUtil
import com.dhyan.app.sync.data.DeviceIdProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import com.dhyan.app.actuator.SystemClock
import com.dhyan.app.collectors.NotifCollector
import com.dhyan.app.data.DecisionDao
import com.dhyan.app.data.DecisionEntity
import com.dhyan.app.data.FeedbackDao
import com.dhyan.app.data.FeedbackEntity
import com.dhyan.app.data.HeldNotifDao
import com.dhyan.app.data.HeldNotifEntity
import com.dhyan.app.twin.decision.ActuationStatus
import com.dhyan.app.twin.decision.PolicyMode
import com.dhyan.app.twin.decision.PolicySettings
import com.dhyan.app.twin.model.ContextSnapshot
import com.dhyan.app.ui.model.LiveContextHolder
import com.dhyan.app.ui.model.PolicySettingsHolder
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class LiveHeldItemUi(
    val keyHash: String,
    val appCat: String,
    val notifCat: String,
    val mechanism: String,
    val state: String,
    val heldSinceMs: Long,
    val holdUntilMs: Long,
    val propensity: Double,
    val decisionAction: String,
    val appLabel: String? = null,
    val packageName: String? = null
) {
    /** How long the alert has waited and when it returns, for the time shown on the screen's clock. */
    fun waitText(nowMs: Long): String {
        val heldMin = (nowMs - heldSinceMs) / 60_000
        val held = when {
            heldMin < 1 -> "Held just now"
            heldMin < 60 -> "Held $heldMin min ago"
            else -> "Held ${heldMin / 60} h ago"
        }
        val leftMin = (holdUntilMs - nowMs) / 60_000
        val back = when {
            holdUntilMs <= nowMs -> "Coming back now"
            leftMin < 1 -> "Back in under a minute"
            leftMin < 60 -> "Back in $leftMin min"
            else -> "Back in ${leftMin / 60} h"
        }
        return "$held. $back."
    }
}

data class LiveDecisionItemUi(
    val id: Long,
    val keyHash: String,
    val action: String,
    val reasonCode: String,
    val safetyReason: String?,
    val deltaLMean: Double?,
    val propensity: Double,
    val timestampAgo: String,
    val actuationStatus: String?,
    val exploration: Boolean,
    val failedOpen: Boolean,
    val mode: String
)

/** The snapshot without its running clock. The screen is rebuilt only when this part changes. */
private fun ContextSnapshot.steadyPart() = copy(ts = 0L, minutesInState = minutesInState.toInt().toDouble())

data class LiveDigestUiState(
    /** False until the first read from the database, so the screen does not claim that nothing waits. */
    val loaded: Boolean = false,
    val mode: PolicyMode = PolicyMode.OFF,
    val killSwitchActive: Boolean = false,
    val contextSnapshot: ContextSnapshot? = null,
    val heldQueue: List<LiveHeldItemUi> = emptyList(),
    val decisionFeed: List<LiveDecisionItemUi> = emptyList(),
    val historyStrip: List<LiveHeldItemUi> = emptyList(),
    val isFakeProvider: Boolean = false,
    val provenance: String = "observed",
    val laptopAvailability: String = "No laptop data"
)

class LiveDigestViewModel(
    private val heldNotifDao: HeldNotifDao,
    private val decisionDao: DecisionDao,
    private val feedbackDao: FeedbackDao,
    private val killSwitchController: KillSwitchController? = null,
    gateway: NotificationGateway? = null,
    private val appLabelDao: AppLabelDao? = null,
    private val clock: Clock = SystemClock,
    val isFakeProvider: Boolean = false,
    val provenance: String = "observed",
    coroutineScope: kotlinx.coroutines.CoroutineScope? = null
) : ViewModel() {

    private val scope = coroutineScope ?: viewModelScope
    private val releaser = HeldReleaser(RoomHeldStore(heldNotifDao), gateway)

    /** One line for the user when something could not be done. */
    private val _message = MutableStateFlow<String?>(null)
    val message: StateFlow<String?> = _message.asStateFlow()
    fun clearMessage() { _message.value = null }

    val uiState: StateFlow<LiveDigestUiState> = combine(
        PolicySettingsHolder.settingsFlow,
        LiveContextHolder.snapshot.distinctUntilChanged { old, new -> old?.steadyPart() == new?.steadyPart() },
        heldNotifDao.observeActive(),
        decisionDao.observeRecent(50),
        heldNotifDao.observeHistory(10)
    ) { settings, snapshot, activeHeld, recentDecisions, history ->
        val now = clock.nowMs()
        val labels = appLabelDao?.loadAll().orEmpty().associateBy { it.pkg.hashCode().toString() }
        val prov = try {
            com.dhyan.app.DhyanApplication.syncManager.contextFuser.currentProvenance()
        } catch (_: Throwable) {
            if (snapshot?.laptopState == com.dhyan.app.twin.model.LaptopState.OFFLINE) "estimated" else "observed"
        }
        LiveDigestUiState(
            loaded = true,
            mode = settings.mode,
            killSwitchActive = settings.killSwitch,
            contextSnapshot = snapshot,
            heldQueue = activeHeld.map { it.toUi(labels) },
            decisionFeed = recentDecisions.map { it.toUi(now) },
            historyStrip = history.map { it.toUi(labels) },
            isFakeProvider = isFakeProvider,
            provenance = prov,
            laptopAvailability = runCatching {
                com.dhyan.app.DhyanApplication.syncManager.contextFuser.laptopAvailability()
            }.getOrDefault("No laptop data")
        )
    }.stateIn(
        scope = scope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = LiveDigestUiState(isFakeProvider = isFakeProvider)
    )

    fun showNow(keyHash: String) {
        scope.launch { release(keyHash) }
    }

    private suspend fun release(keyHash: String) {
        val item = heldNotifDao.get(keyHash) ?: return
        if (!releaser.release(item)) _message.value = NOT_CONNECTED
    }

    fun markImportant(keyHash: String, decisionId: Long) {
        scope.launch {
            feedbackDao.insert(
                FeedbackEntity(
                    ts = clock.nowMs(),
                    decisionId = decisionId,
                    type = "override_allow",
                    comment = null
                )
            )
            release(keyHash)
        }
    }

    fun markNoise(keyHash: String, decisionId: Long) {
        scope.launch {
            feedbackDao.insert(
                FeedbackEntity(
                    ts = clock.nowMs(),
                    decisionId = decisionId,
                    type = "thumbs_down",
                    comment = null
                )
            )
        }
    }

    fun releaseAll() {
        scope.launch {
            val waiting = heldNotifDao.allActive().size
            if (releaser.releaseAll() < waiting) _message.value = NOT_CONNECTED
        }
    }

    /** Deletes today's records from this phone. What the model already learned is kept. */
    fun forgetToday(context: Context) {
        scope.launch(Dispatchers.IO) {
            val since = LogicalDayUtil.startOfLogicalDay()
            decisionDao.deleteSince(since)
            heldNotifDao.deleteSettledSince(since)
            DhyanDatabase.getInstance(context).eventDao().deleteSince(since, DeviceIdProvider.getDeviceId(context))
            PrivacyLedgerManager.getInstance(context).resetToday()
            _message.value = "Today's records were deleted from this phone."
        }
    }

    fun toggleKillSwitch() {
        scope.launch {
            val current = PolicySettingsHolder.get().killSwitch
            val next = !current
            PolicySettingsHolder.setKillSwitch(next)
            if (next && killSwitchController != null) {
                killSwitchController.activate()
            }
        }
    }

    fun setMode(mode: PolicyMode) {
        PolicySettingsHolder.setMode(mode)
    }

    fun startFocusSession(minutes: Double, task: String = "coding", strict: Boolean = false) {
        scope.launch {
            val sync = runCatching { com.dhyan.app.DhyanApplication.syncManager }.getOrNull()
            if (sync != null) {
                sync.startFocusSession(minutes, task, strict)
            } else {
                val taskType = try {
                    com.dhyan.app.twin.model.TaskType.valueOf(task.uppercase())
                } catch (_: Exception) {
                    com.dhyan.app.twin.model.TaskType.UNKNOWN
                }
                val now = clock.nowMs()
                val cur = LiveContextHolder.currentSnapshot()
                val session = com.dhyan.app.twin.model.DeclaredSession(
                    task = taskType,
                    plannedMin = minutes,
                    strict = strict,
                    startedTs = now
                )
                val updated = cur?.copy(declaredSession = session, taskSource = com.dhyan.app.twin.model.TaskSource.DECLARED)
                    ?: com.dhyan.app.twin.model.ContextSnapshot(
                        ts = now,
                        focusState = com.dhyan.app.twin.model.FocusState.WORKING,
                        taskType = taskType,
                        taskSource = com.dhyan.app.twin.model.TaskSource.DECLARED,
                        confidence = 0.5,
                        hourBand = "afternoon",
                        minutesInState = 0.0,
                        fatigueBand = "low",
                        recentInterrupts30m = 0,
                        laptopState = com.dhyan.app.twin.model.LaptopState.OFFLINE,
                        phoneState = com.dhyan.app.twin.model.PhoneState.IN_APP,
                        secondScreenOverlap = false,
                        declaredSession = session
                    )
                LiveContextHolder.update(updated)
            }
        }
    }

    fun endFocusSession() {
        scope.launch {
            val sync = runCatching { com.dhyan.app.DhyanApplication.syncManager }.getOrNull()
            if (sync != null) {
                sync.endFocusSession()
            } else {
                val cur = LiveContextHolder.currentSnapshot()
                if (cur != null) {
                    LiveContextHolder.update(
                        cur.copy(taskSource = com.dhyan.app.twin.model.TaskSource.INFERRED, declaredSession = null)
                    )
                }
            }
        }
    }

    private fun HeldNotifEntity.toUi(labels: Map<String, AppLabelEntity>): LiveHeldItemUi {
        return LiveHeldItemUi(
            keyHash = keyHash,
            appCat = appCat,
            notifCat = notifCat,
            mechanism = mechanism,
            state = state,
            heldSinceMs = heldSinceMs,
            holdUntilMs = holdUntilMs,
            propensity = propensity,
            decisionAction = decisionAction,
            appLabel = labels[pkgHash]?.label,
            packageName = labels[pkgHash]?.pkg
        )
    }

    companion object {
        const val NOT_CONNECTED = "Notification access is off or still starting, so Android did not release the alert."
    }

    private fun DecisionEntity.toUi(nowMs: Long): LiveDecisionItemUi {
        val elapsedSec = ((nowMs - ts) / 1000).coerceAtLeast(0)
        val ago = when {
            elapsedSec < 60 -> "${elapsedSec}s ago"
            elapsedSec < 3600 -> "${elapsedSec / 60}m ago"
            else -> "${elapsedSec / 3600}h ago"
        }
        return LiveDecisionItemUi(
            id = id,
            keyHash = keyHash,
            action = action,
            reasonCode = reasonCode,
            safetyReason = safetyReason,
            deltaLMean = deltaLMean,
            propensity = propensity,
            timestampAgo = ago,
            actuationStatus = actuationStatus,
            exploration = exploration,
            failedOpen = failedOpen,
            mode = mode
        )
    }
}

/** Posts one harmless alert so the user can see holding work from start to finish. */
internal fun sendTestAlert(context: Context) {
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val channel = NotificationChannel(
            NotifCollector.TEST_CHANNEL_ID,
            "Test alerts",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Used by the Send test alert button in Settings"
            enableVibration(true)
        }
        nm.createNotificationChannel(channel)
    }
    val notif = NotificationCompat.Builder(
        context,
        NotifCollector.TEST_CHANNEL_ID
    )
        .setSmallIcon(com.dhyan.app.R.drawable.ic_stat_hunch)
        .setContentTitle("Hunch test alert")
        .setContentText("During a focus session this alert is held until the session ends.")
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setCategory(Notification.CATEGORY_SOCIAL)
        .setAutoCancel(true)
        .build()

    nm.notify(99999, notif)
}
