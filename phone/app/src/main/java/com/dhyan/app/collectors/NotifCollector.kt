package com.dhyan.app.collectors

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.dhyan.app.actuator.ActuationCoordinator
import com.dhyan.app.actuator.AndroidNotificationGateway
import com.dhyan.app.actuator.FocusLeaseController
import com.dhyan.app.actuator.NotificationGateway
import com.dhyan.app.actuator.release.ReleaseJobScheduler
import com.dhyan.app.data.AppLabelDao
import com.dhyan.app.data.AppLabelEntity
import com.dhyan.app.data.HeldNotifDao
import com.dhyan.app.data.HeldNotifEntity
import com.dhyan.app.data.RoomDecisionLogStore
import com.dhyan.app.ingest.ClockOffset
import com.dhyan.app.ingest.EpisodeRuntime
import com.dhyan.app.ingest.AlertIdentity
import com.dhyan.app.ingest.AppCategorizer
import com.dhyan.app.ingest.Normalizer
import com.dhyan.app.ingest.NotifExtractor
import com.dhyan.app.ingest.RecentAlerts
import com.dhyan.app.ingest.SenderIdentity
import com.dhyan.app.privacy.LedgerCount
import com.dhyan.app.privacy.PrivacyLedgerManager
import com.dhyan.app.safety.FailOpen
import com.dhyan.app.safety.HoldPolicy
import com.dhyan.app.twin.decision.Action
import com.dhyan.app.twin.decision.ActuationStatus
import com.dhyan.app.twin.decision.Decision
import com.dhyan.app.twin.decision.DecisionProvider
import com.dhyan.app.twin.decision.DecisionRecordFactory
import com.dhyan.app.twin.decision.ImportanceProvider
import com.dhyan.app.twin.decision.NotificationFacts
import com.dhyan.app.twin.decision.PolicyMode
import com.dhyan.app.twin.decision.PolicySettings
import com.dhyan.app.twin.context.HourBand
import com.dhyan.app.twin.model.ContextSnapshot
import com.dhyan.app.twin.model.FocusState
import com.dhyan.app.twin.model.LaptopState
import com.dhyan.app.twin.model.PhoneState
import com.dhyan.app.twin.model.TaskSource
import com.dhyan.app.twin.model.TaskType
import com.dhyan.app.ui.model.LiveContextHolder
import com.dhyan.app.ui.model.PolicySettingsHolder
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Notification Listener Service — the primary notification data source.
 *
 * PRIVACY CONTRACT:
 * - This service NEVER persists notification titles, text, or body in plaintext.
 * - Only the notification category, app package (resolved to category then discarded),
 *   sender hash (from MessagingStyle only, salted SHA-256), and VIP flag are stored.
 * - In M6, [NotifExtractor] extracts transient in-memory booleans (isOtpLike, hasEmergencyKeyword)
 *   and an ephemeral holdPayload passed directly to KeystoreHeldTextCipher.
 */
class NotifCollector : NotificationListenerService() {

    private val scope = CoroutineScope(Dispatchers.Default + SupervisorJob())

    /** The same salt Settings uses for trusted senders. */
    private val senderSalt: String by lazy { SenderIdentity.salt(applicationContext) }

    /**
     * Listener registry — wires in the real ingest pipeline.
     * Functions receive (appCat, notifCat, senderHash, isVip, ts).
     */
    var onEvent: ((appCat: String, notifCat: String, senderHash: String?, isVip: Boolean, ts: Long) -> Unit)? = null

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        sbn ?: return

        // 1. Ignore ongoing foreground notifications (e.g. media player, active timer)
        if (sbn.isOngoing) return

        val isTestNotif = sbn.notification?.channelId == TEST_CHANNEL_ID

        // 2. Ignore our own app's notifications (foreground service, digest cards), unless it's the test channel
        if (sbn.packageName == packageName && !isTestNotif) return

        val ts = ClockOffset.adjustedNow()
        val pkg = sbn.packageName ?: return

        // MUwS compliance: OS/security/payment packages always bypass — never held or canceled
        if (com.dhyan.app.safety.NotificationTriageEngine.isSystemExemptPackage(pkg)) return

        val notification = sbn.notification ?: return
        val androidCat = notification.category
        val isMessaging = hasMessagingStyle(notification)
        val senderRaw = NotifExtractor.senderName(notification)?.let(SenderIdentity::normalize)

        val norm = Normalizer.normalizeNotif(
            pkg = pkg,
            notifCategory = androidCat,
            senderRaw = senderRaw,
            salt = senderSalt,
            ts = ts,
            isMessaging = isMessaging,
            appCat = AppCategorizer.categorize(pkg, packageManager)
        )

        val isVip = checkVip(norm.senderHash)

        // Ephemeral text-derived safety flags and transient hold payload (D56-1, D6-1)
        val extracted = NotifExtractor.extract(notification)

        // Dynamically record app label into Room app_labels for Simulate screen
        scope.launch(Dispatchers.IO) {
            appLabelDaoInstance?.let { dao ->
                val appLabel = runCatching {
                    packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
                }.getOrDefault(pkg.substringAfterLast('.'))
                dao.upsert(
                    AppLabelEntity(
                        pkg = pkg,
                        category = norm.appCat,
                        label = appLabel,
                        updatedMs = ts
                    )
                )
            }
        }

        // Notify telemetry / ingest listeners
        scope.launch {
            onEvent?.invoke(norm.appCat, norm.notifCat, norm.senderHash, isVip, norm.ts)
            EpisodeRuntime.instance?.onNotificationPosted(
                key = sbn.key ?: "",
                appCat = norm.appCat,
                notifCat = norm.notifCat,
                senderHash = norm.senderHash,
                isVip = isVip,
                urgencyScore = 0.0,
                ts = norm.ts
            )
        }

        // Decision and Actuation pipeline
        scope.launch(Dispatchers.Default) {
            processDecisionAndActuation(sbn, pkg, norm, isVip, extracted, ts, isTestNotif, androidCat)
        }
    }

    private suspend fun processDecisionAndActuation(
        sbn: StatusBarNotification,
        pkg: String,
        norm: Normalizer.NormalizedNotif,
        isVip: Boolean,
        extracted: NotifExtractor.ExtractedNotif,
        ts: Long,
        isTestNotif: Boolean = false,
        androidCat: String? = null
    ) {
        val provider = decisionProvider ?: return
        val logStore = decisionLogStore ?: return
        val keyHash = computeKeyHash(sbn, norm.senderHash)
        sbn.key?.let {
            AndroidNotificationGateway.platformKeys[keyHash] = it
            AndroidNotificationGateway.platformKeys[it] = it
        }

        if (sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) {
            holdSummaryOfHeldGroup(sbn, pkg, keyHash, ts)
            return
        }

        // Android posts a snoozed alert again when its time is up. Let it through, once and for all.
        val heldBefore = heldNotifDaoInstance?.get(keyHash)
        if (heldBefore != null) {
            if (heldBefore.state in ACTIVE_STATES) {
                if (ts - heldBefore.heldSinceMs < AlertIdentity.SAME_POST_MS) return
                heldNotifDaoInstance?.setState(keyHash, ActuationStatus.RELEASED.name)
            }
            logStore.updateStatus(keyHash, heldBefore.postedTsMs, ActuationStatus.RELEASED.name)
            return
        }
        if (!decidedAlerts.add(keyHash)) return

        val facts = NotificationFacts(
            keyHash = keyHash,
            postedTsMs = sbn.postTime,
            pkg = pkg,
            appCat = norm.appCat,
            notifCat = norm.notifCat,
            senderHash = norm.senderHash,
            isVip = isVip,
            urgencyScore = 0.0,
            hasReplyAction = hasReplyAction(sbn.notification),
            isMessagingStyle = norm.isMessagingStyle,
            repeatCount5m = 0,
            isOtpLike = extracted.isOtpLike,
            hasEmergencyKeyword = extracted.hasEmergencyKeyword
        )

        val snapshot = LiveContextHolder.snapshot.value ?: fallbackSnapshot(ts)
        val settings = PolicySettingsHolder.get()

        // Absolute Safety / Never-Hold Rules:
        // Never suppress call (CATEGORY_CALL), calendar_alarm (CATEGORY_ALARM), otp (isOtpLike),
        // emergency keywords (hasEmergencyKeyword), or VIP senders.
        val isCallOrAlarm = androidCat == Notification.CATEGORY_CALL ||
            androidCat == Notification.CATEGORY_ALARM ||
            (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S && androidCat == Notification.CATEGORY_WORKOUT) ||
            androidCat == Notification.CATEGORY_NAVIGATION

        val isNeverSuppress = isCallOrAlarm || extracted.isOtpLike || extracted.hasEmergencyKeyword || isVip ||
            pkg in settings.allowListPackages
        if (extracted.isOtpLike) PrivacyLedgerManager.getInstance(applicationContext).add(LedgerCount.CODE_PASSED)

        val sessionEndMs = HoldPolicy.activeSessionEndMs(snapshot.declaredSession, ts)

        val isDeepFocus = runCatching { FocusLeaseController.getInstance(applicationContext).isDeepFocusActive.value }.getOrDefault(false) ||
            snapshot.focusState == FocusState.DEEP_FOCUS

        // In a session the alert is held anyway. The model still estimates what it would have cost.
        val estimateSettings = if (sessionEndMs != null && settings.mode == PolicyMode.OFF) {
            settings.asDryRun()
        } else settings

        // 1. Compute decision
        val computedDecision = if (isNeverSuppress) {
            FailOpen.decision(facts, ts, if (isVip) "vip_sender" else "safety_never_hold").copy(
                failedOpen = false,
                safetyReason = if (isVip) "VIP sender" else "Critical safety classification",
                explanation = "Allowed immediately: high-priority essential alert."
            )
        } else if (isTestNotif) {
            FailOpen.decision(facts, ts, "test_interception").copy(
                action = Action.DELAY,
                failedOpen = false,
                holdMinutes = 15.0,
                explanation = "Test alert."
            )
        } else {
            // The snapshot is refreshed on every read, so it can be a few milliseconds newer than the alert.
            provider.decide(facts, snapshot, estimateSettings, maxOf(ts, snapshot.ts))
        }

        // 2. Score importance for logging
        val importance = importanceProvider?.score(facts) ?: 0.5

        // 3. Log decision record
        val record = DecisionRecordFactory.from(facts, computedDecision, snapshot, estimateSettings, importance)
        logStore.append(record)

        // 4. Act on it only where the user's settings allow that
        val hold = HoldPolicy.shouldHold(
            settings = settings,
            isProtected = isNeverSuppress,
            sessionActive = sessionEndMs != null,
            modelWantsHold = computedDecision.action != Action.ALLOW,
            inferredDeepFocus = isDeepFocus && computedDecision.reasonCode != "high_importance",
        )
        if (!hold) return

        val heldDao = heldNotifDaoInstance ?: return
        val gateway = gatewayInstance ?: return
        val waitMs = HoldPolicy.holdMs(computedDecision.holdMinutes, sessionEndMs, ts)

        // Write the row first, so an alert can never be hidden without a record of it.
        heldDao.insert(
            HeldNotifEntity(
                keyHash = keyHash,
                mechanism = "SNOOZE",
                state = ActuationStatus.HELD.name,
                appCat = norm.appCat,
                notifCat = norm.notifCat,
                senderHash = norm.senderHash,
                postedTsMs = sbn.postTime,
                heldSinceMs = ts,
                holdUntilMs = ts + waitMs,
                expiresAtMs = ts + RETENTION_MS,
                ciphertext = null,
                iv = null,
                platformId = sbn.id,
                pkgHash = pkg.hashCode().toString(),
                decisionAction = computedDecision.action.name,
                propensity = computedDecision.propensity
            )
        )
        val result = gateway.snooze(
            keyHash = sbn.key ?: keyHash,
            platformId = sbn.id,
            packageName = pkg,
            snoozeDurationMs = waitMs
        )
        if (result !is NotificationGateway.Result.Ok) {
            heldDao.setState(keyHash, ActuationStatus.FAILED_OPEN.name)
            logStore.updateStatus(keyHash, sbn.postTime, ActuationStatus.FAILED_OPEN.name)
            return
        }
        logStore.updateStatus(keyHash, sbn.postTime, ActuationStatus.HELD.name)
        releaseScheduler?.scheduleRelease(keyHash, ts + waitMs)
        PrivacyLedgerManager.getInstance(applicationContext).add(LedgerCount.NOTIFICATION_HELD)
        runCatching { com.dhyan.app.DhyanApplication.syncManager.sendUrgentHeldNotification() }
    }

    /**
     * Snoozing a group summary makes Android snooze every alert in the group, one-time codes and
     * trusted senders included. So a summary is never judged on its own. It is hidden only when
     * everything it stands for is already held, and it comes back together with those alerts.
     */
    private suspend fun holdSummaryOfHeldGroup(sbn: StatusBarNotification, pkg: String, keyHash: String, ts: Long) {
        delay(SUMMARY_SETTLE_MS) // The alerts of the same group are being decided at this moment.
        val groupKey = sbn.groupKey ?: return
        val anyShown = activeNotifications.orEmpty().any { it.groupKey == groupKey && it.key != sbn.key }
        val anyHeld = snoozedNotifications.orEmpty().any { it.groupKey == groupKey && it.key != sbn.key }
        if (anyShown || !anyHeld || !heldSummaries.add(keyHash)) return
        val sessionEndMs = HoldPolicy.activeSessionEndMs(LiveContextHolder.snapshot.value?.declaredSession, ts)
        gatewayInstance?.snooze(sbn.key, sbn.id, pkg, HoldPolicy.holdMs(null, sessionEndMs, ts))
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {
        sbn?.key?.let { AndroidNotificationGateway.platformKeys.values.remove(it) }
    }

    override fun onListenerConnected() {
        super.onListenerConnected()
        AndroidNotificationGateway.listenerService = this
    }

    override fun onListenerDisconnected() {
        super.onListenerDisconnected()
        AndroidNotificationGateway.listenerService = null
        requestRebind(ComponentName(this, NotifCollector::class.java))
    }

    // ── Private helpers ────────────────────────────────────────────────────

    private fun hasMessagingStyle(notification: Notification): Boolean {
        val extras = notification.extras ?: return false
        return extras.containsKey(Notification.EXTRA_MESSAGES)
            || extras.containsKey(Notification.EXTRA_MESSAGING_PERSON)
    }

    private fun hasReplyAction(notification: Notification?): Boolean {
        val actions = notification?.actions ?: return false
        for (action in actions) {
            if (action?.remoteInputs?.isNotEmpty() == true) return true
        }
        return false
    }

    private fun computeKeyHash(sbn: StatusBarNotification, senderHash: String?): String =
        AlertIdentity.hash(sbn.packageName, sbn.id, sbn.tag, sbn.notification.`when`, sbn.postTime, senderHash)

    private fun fallbackSnapshot(nowMs: Long) = ContextSnapshot(
        ts = nowMs,
        focusState = FocusState.WORKING,
        taskType = TaskType.UNKNOWN,
        taskSource = TaskSource.INFERRED,
        confidence = 0.5,
        hourBand = HourBand.from(java.time.LocalTime.now().hour).wire,
        minutesInState = 0.0,
        fatigueBand = "low",
        recentInterrupts30m = 0,
        laptopState = LaptopState.OFFLINE,
        phoneState = PhoneState.IN_APP,
        secondScreenOverlap = false,
        declaredSession = null
    )

    private fun checkVip(senderHash: String?): Boolean {
        senderHash ?: return false
        return vipHashSet.contains(senderHash)
    }

    companion object {
        const val TEST_CHANNEL_ID = "dhyan_interception_test"

        @Volatile var vipHashSet: Set<String> = emptySet()
        @Volatile var coordinator: ActuationCoordinator? = null
        @Volatile var decisionProvider: DecisionProvider? = null
        @Volatile var decisionLogStore: RoomDecisionLogStore? = null
        @Volatile var importanceProvider: ImportanceProvider? = null
        @Volatile var appLabelDaoInstance: AppLabelDao? = null
        @Volatile var heldNotifDaoInstance: HeldNotifDao? = null
        @Volatile var gatewayInstance: NotificationGateway? = null
        @Volatile var releaseScheduler: ReleaseJobScheduler? = null

        private const val SUMMARY_SETTLE_MS = 400L
        private val heldSummaries = RecentAlerts()
        private val decidedAlerts = RecentAlerts()

        /** For alerts whose record is about to be deleted, so they are not judged again when Android returns them. */
        fun letThrough(keyHash: String) { decidedAlerts.add(keyHash) }

        private const val RETENTION_MS = 7 * 24 * 3600 * 1000L
        private val ACTIVE_STATES = setOf(ActuationStatus.HELD.name, ActuationStatus.SNOOZED.name)

        fun isEnabled(context: Context): Boolean {
            val flat = android.provider.Settings.Secure.getString(
                context.contentResolver,
                "enabled_notification_listeners"
            )
            return flat?.contains(context.packageName) == true
        }
    }
}

/** The same settings, but only estimating. Lives here because the decision package is a frozen contract. */
private fun PolicySettings.asDryRun() = PolicySettings(
    PolicyMode.DRY_RUN, killSwitch, kappaDPerHour, explorationEnabled, epsilon, strictSession,
    allowListPackages, seed, digestIntervalMin
)
