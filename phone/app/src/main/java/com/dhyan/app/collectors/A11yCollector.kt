package com.dhyan.app.collectors

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.AccessibilityServiceInfo
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.accessibility.AccessibilityEvent
import com.dhyan.app.DhyanApplication
import com.dhyan.app.doomscroll.DoomscrollStage
import com.dhyan.app.doomscroll.DoomscrollVelocityBreaker
import com.dhyan.app.ingest.AppCategorizer
import com.dhyan.app.ingest.ClockOffset
import com.dhyan.app.ingest.EpisodeRuntime
import com.dhyan.app.ingest.Normalizer
import com.dhyan.app.privacy.LedgerCount
import com.dhyan.app.privacy.PrivacyLedgerManager
import com.dhyan.app.safety.HoldPolicy
import com.dhyan.app.twin.model.DeclaredSession
import com.dhyan.app.twin.model.PhoneState
import com.dhyan.app.ui.model.LiveContextHolder
import com.dhyan.app.ui.shield.FocusShieldActivity
import com.dhyan.app.wellbeing.BedtimeManager
import com.dhyan.app.wellbeing.BedtimeSchedule
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/**
 * Optional accessibility service. It is told which app comes to the front and nothing else:
 * canRetrieveWindowContent is false, and scrolling, text and input events are never requested.
 *
 * From that it blocks distracting apps during a focus session and, by measuring how long a feed
 * stays open, interrupts long scrolling.
 */
class A11yCollector : AccessibilityService() {

    private val scope = CoroutineScope(Dispatchers.Default + SupervisorJob())
    private var dwellJob: Job? = null
    private var lastBrakeStage = DoomscrollStage.NONE
    private var bedtime: BedtimeSchedule? = null
    private var bedtimeReadMs = 0L

    /** Emits (appCat, surface, ts) on surface/app changes. */
    var onSurfaceChange: ((appCat: String, surface: String, ts: Long) -> Unit)? = null

    @Volatile private var currentPkg: String = ""
    @Volatile private var currentAppCat: String = "other"
    @Volatile private var currentSurface: String = "other"

    companion object {
        private const val DWELL_SAMPLE_MS = 15_000L
        private const val BEDTIME_REFRESH_MS = 60 * 60_000L

        /** Measures time spent in feeds. The Study pass card switches its study window on and off. */
        val feedTimer = DoomscrollVelocityBreaker()

        var instance: A11yCollector? = null
            private set

        @Volatile var isServiceConnected: Boolean = false
            private set

        /** Temporary mindful pass until timestamp */
        @Volatile var mindfulPauseUntilMs: Long = 0L
            private set

        /** User toggle for Focus Shield blocking */
        @Volatile var focusShieldEnabled: Boolean = true

        /** User toggle for the doomscroll brake */
        @Volatile var doomscrollBrakeEnabled: Boolean = true

        /** User toggle for the shorter limit during the bedtime schedule */
        @Volatile var bedtimeGuardianEnabled: Boolean = true

        val ALLOWED_BROWSER_PACKAGES = setOf(
            "com.android.chrome",
            "org.mozilla.firefox",
            "com.brave.browser",
            "com.microsoft.emmx"
        )

        /** Essential utility apps that are NEVER restricted (2FA, Phone, Clock, Calculator, Web Browsers) */
        val ESSENTIAL_WHITELIST_PACKAGES = setOf(
            "com.google.android.dialer",
            "com.samsung.android.dialer",
            "com.android.dialer",
            "com.google.android.apps.authenticator2",
            "com.authy.authy",
            "com.azure.authenticator",
            "com.x8bit.bitwarden",
            "com.onepassword.android",
            "com.google.android.calculator",
            "com.sec.android.app.popupcalculator",
            "com.google.android.deskclock",
            "com.sec.android.app.clockpackage",
            "com.android.settings",
            "com.android.chrome",
            "org.mozilla.firefox",
            "com.brave.browser",
            "com.microsoft.emmx"
        )

        /** User-defined whitelisted packages */
        @Volatile var customAllowedPackages: Set<String> = emptySet()

        val RESTRICTED_APP_CATEGORIES = setOf(
            AppCategorizer.Cat.SOCIAL,
            AppCategorizer.Cat.VIDEO,
            AppCategorizer.Cat.GAMES
        )

        val RESTRICTED_PACKAGES = setOf(
            "com.instagram.android",
            "com.zhiliaoapp.musically", // TikTok
            "com.ss.android.ugc.trill",
            "com.twitter.android",
            "com.reddit.frontpage",
            "com.facebook.katana",
            "com.snapchat.android",
            "com.pinterest"
        )

        fun grantMindfulPause(durationMs: Long = 60_000L) {
            mindfulPauseUntilMs = System.currentTimeMillis() + durationMs
        }
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        isServiceConnected = true

        serviceInfo = serviceInfo.apply {
            eventTypes = AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED
            feedbackType = AccessibilityServiceInfo.FEEDBACK_GENERIC
            flags = 0
            notificationTimeout = 50L
        }
        startFeedTimer()
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        event ?: return

        when (event.eventType) {
            AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED -> {
                val pkg = event.packageName?.toString() ?: return
                // While Hunch itself is open, the app behind it is not being used.
                if (pkg == packageName) currentPkg = ""
                if (pkg != currentPkg && pkg != packageName) {
                    currentPkg = pkg
                    val appCat = AppCategorizer.categorize(pkg, packageManager)
                    val surface = Normalizer.surfaceForCat(appCat)
                    currentAppCat = appCat
                    currentSurface = surface
                    val now = ClockOffset.adjustedNow()

                    ledger.add(LedgerCount.APP_TRANSITION)

                    // 1. Real-time context feed to ContextFuser
                    val sync = runCatching { DhyanApplication.syncManager }.getOrNull()
                    sync?.contextFuser?.updatePhoneState(
                        phoneState = PhoneState.IN_APP,
                        phoneAppCat = appCat
                    )

                    // 2. Canonical event persistence and real-time outbound sync
                    val payload = mapOf("pkg" to pkg, "surface" to surface)
                    sync?.recordLocalEvent("surface_change", "a11y", payload, now)
                    EpisodeRuntime.instance?.onAppForeground(appCat, surface, now)
                    onSurfaceChange?.invoke(appCat, surface, now)

                    // 3. Real-Time Focus Shield Enforcement
                    checkAndEnforceFocusShield(pkg, appCat, surface, now)
                }
            }
        }
    }

    private fun checkAndEnforceFocusShield(pkg: String, appCat: String, surface: String, nowMs: Long) {
        if (!focusShieldEnabled || com.dhyan.app.helpers.SmartHelpers.inCall(this)) return

        // Respect essential utilities and custom whitelist
        if (pkg in ESSENTIAL_WHITELIST_PACKAGES || pkg in customAllowedPackages) {
            return
        }

        // A study pass opens YouTube and Reddit for the time the user asked for.
        if (feedTimer.isStudyPassActive(nowMs) && pkg in DoomscrollVelocityBreaker.DUAL_USE_STUDY_PACKAGES) return

        val activeSession = getActiveFocusSession(nowMs) ?: return
        val isRestricted = pkg in RESTRICTED_PACKAGES || appCat in RESTRICTED_APP_CATEGORIES

        if (isRestricted) {
            if (System.currentTimeMillis() > mindfulPauseUntilMs) {
                ledger.add(LedgerCount.APP_BLOCKED)
                interceptDistraction(pkg, appCat, activeSession, "app_restricted")
            }
        }
    }

    private val ledger by lazy { PrivacyLedgerManager.getInstance(applicationContext) }

    private fun getActiveFocusSession(nowMs: Long): DeclaredSession? {
        val sync = runCatching { DhyanApplication.syncManager }.getOrNull()
        val snapshot = sync?.contextFuser?.currentSnapshot() ?: LiveContextHolder.currentSnapshot()
        return snapshot?.declaredSession?.takeIf { HoldPolicy.activeSessionEndMs(it, nowMs) != null }
    }

    private fun startFeedTimer() {
        dwellJob?.cancel()
        dwellJob = scope.launch {
            while (isActive) {
                delay(DWELL_SAMPLE_MS)
                runCatching { enforceOpenApp(ClockOffset.adjustedNow()) }
                runCatching { sampleFeedTime(System.currentTimeMillis()) }
            }
        }
    }

    /** Covers an app that was already open when the session began, or when its extra minute ran out. */
    private fun enforceOpenApp(nowMs: Long) {
        val screenOn = (getSystemService(Context.POWER_SERVICE) as? PowerManager)?.isInteractive == true
        if (screenOn && currentPkg.isNotBlank()) checkAndEnforceFocusShield(currentPkg, currentAppCat, currentSurface, nowMs)
    }

    private fun sampleFeedTime(nowMs: Long) {
        val screenOn = (getSystemService(Context.POWER_SERVICE) as? PowerManager)?.isInteractive == true
        if (!screenOn || currentPkg.isBlank() || com.dhyan.app.helpers.SmartHelpers.inCall(this)) {
            feedTimer.reset()
            lastBrakeStage = DoomscrollStage.NONE
            return
        }
        val nightLimit = bedtimeGuardianEnabled && isBedtime(nowMs)
        val status = feedTimer.evaluateForegroundSample(currentPkg, nowMs, isHighRiskContext = nightLimit)
        val entered = status.stage != lastBrakeStage
        lastBrakeStage = status.stage
        if (!entered || nowMs <= mindfulPauseUntilMs || !(nightLimit || doomscrollBrakeEnabled)) return

        when (status.stage) {
            DoomscrollStage.GENTLE_NUDGE, DoomscrollStage.ASK_IF_STUDYING -> triggerDoomscrollHaptic()
            DoomscrollStage.FIRM_BREAKER -> {
                feedTimer.reset()
                lastBrakeStage = DoomscrollStage.NONE
                ledger.add(LedgerCount.SCROLL_INTERRUPTED)
                interruptScrolling(currentAppCat, if (nightLimit) "bedtime_guardian" else "doomscroll_detected")
            }
            else -> Unit
        }
    }

    /** Reading the schedule looks through a week of usage history, so it is refreshed hourly. */
    private fun isBedtime(nowMs: Long): Boolean {
        val known = bedtime?.takeIf { nowMs - bedtimeReadMs in 0 until BEDTIME_REFRESH_MS }
            ?: BedtimeManager(applicationContext).getBedtimeSchedule().also { bedtime = it; bedtimeReadMs = nowMs }
        return known.isCurrentlyBedtime(nowMs)
    }

    private fun interceptDistraction(
        pkg: String,
        appCat: String,
        activeSession: DeclaredSession,
        reason: String
    ) {
        // The pause screen covers the app and goes home when it closes. Going home first could hide the pause screen.
        // 1. Gentle haptic alert
        triggerDoomscrollHaptic()

        // 2. Mark state as DISTRACTED and sync across to laptop & VS Code
        val sync = runCatching { DhyanApplication.syncManager }.getOrNull()
        sync?.contextFuser?.updatePhoneState(
            phoneState = PhoneState.SCROLLING,
            phoneAppCat = appCat
        )

        // 3. Show the pause screen
        val remainingMin = maxOf(
            1,
            ((activeSession.startedTs + (activeSession.plannedMin * 60_000L) - System.currentTimeMillis()) / 60_000L).toInt()
        )

        val shieldIntent = Intent(this, FocusShieldActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            putExtra(FocusShieldActivity.EXTRA_BLOCKED_APP, appCat)
            putExtra(FocusShieldActivity.EXTRA_REASON, reason)
            putExtra(FocusShieldActivity.EXTRA_TASK_NAME, activeSession.task.wire)
            putExtra(FocusShieldActivity.EXTRA_REMAINING_MIN, remainingMin)
        }
        startActivity(shieldIntent)
    }

    private fun interruptScrolling(appCat: String, reason: String) {
        triggerDoomscrollHaptic()

        val sync = runCatching { DhyanApplication.syncManager }.getOrNull()
        sync?.contextFuser?.updatePhoneState(
            phoneState = PhoneState.SCROLLING,
            phoneAppCat = appCat
        )

        val shieldIntent = Intent(this, FocusShieldActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            putExtra(FocusShieldActivity.EXTRA_BLOCKED_APP, appCat)
            putExtra(FocusShieldActivity.EXTRA_REASON, reason)
            putExtra(FocusShieldActivity.EXTRA_TASK_NAME, "")
            putExtra(FocusShieldActivity.EXTRA_REMAINING_MIN, 0)
        }
        startActivity(shieldIntent)
    }

    private fun triggerDoomscrollHaptic() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                vm?.defaultVibrator?.vibrate(
                    VibrationEffect.createWaveform(longArrayOf(0, 100, 80, 100), -1)
                )
            } else {
                @Suppress("DEPRECATION")
                val v = getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v?.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 100, 80, 100), -1))
                } else {
                    @Suppress("DEPRECATION")
                    v?.vibrate(150L)
                }
            }
        } catch (_: Exception) {}
    }

    /** Android asks for spoken or vibrating feedback to stop. The service itself keeps running. */
    override fun onInterrupt() = Unit

    override fun onUnbind(intent: Intent?): Boolean {
        stop()
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        stop()
        super.onDestroy()
    }

    private fun stop() {
        dwellJob?.cancel()
        feedTimer.reset()
        instance = null
        isServiceConnected = false
    }
}
