package com.dhyan.app.helpers

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.hardware.SensorManager
import android.media.AudioManager
import android.os.Build
import com.dhyan.app.DhyanApplication
import com.dhyan.app.R
import com.dhyan.app.audio.EarbudsFlowTrigger
import com.dhyan.app.calls.CallAutoPauseMonitor
import com.dhyan.app.gesture.FlipToFocusDetector
import com.dhyan.app.phantom.PhantomTrigger
import com.dhyan.app.phantom.PhantomUnlockDetector
import com.dhyan.app.qs.CompanionPreferences
import com.dhyan.app.wellbeing.BedtimeManager

/** The optional helpers a person can turn on. All are off until then. */
enum class Helper(val title: String, val description: String) {
    FLIP("Flip to focus", "Lay the phone face down to start a 25 minute session."),
    EARBUDS("Earbuds prompt", "When you connect earbuds, offer to start a session."),
    PICKUPS("Quick pickup check", "After several very short pickups in a row, ask if you meant to."),
}

/** Runs the helpers inside the foreground service. */
class SmartHelpers(private val context: Context) {
    private val preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private val pickups = PhantomUnlockDetector(context)
    private var flip: FlipToFocusDetector? = null
    private var earbuds: EarbudsFlowTrigger? = null
    private var unlockedAt = 0L

    // Kept in a field: SharedPreferences holds its listeners weakly.
    private val changed = SharedPreferences.OnSharedPreferenceChangeListener { _, _ -> apply() }

    fun start() {
        preferences.registerOnSharedPreferenceChangeListener(changed)
        apply()
    }

    fun stop() {
        preferences.unregisterOnSharedPreferenceChangeListener(changed)
        flip?.stop()
        flip = null
        earbuds?.stopListening()
        earbuds = null
    }

    fun onScreenEvent(kind: String, ts: Long) {
        when (kind) {
            "pickup", "unlock" -> unlockedAt = ts
            "screen_off" -> {
                val started = unlockedAt.also { unlockedAt = 0L }
                if (started <= 0L || !enabled(context, Helper.PICKUPS) || inCall(context)) return
                val decision = pickups.onSessionCompleted(started, (ts - started).coerceAtLeast(0L), null)
                if (decision.trigger != PhantomTrigger.NONE) {
                    notify(context, PICKUP_ID, decision.humanPrompt.orEmpty(), offerSession = false)
                }
            }
        }
    }

    private fun apply() {
        if (enabled(context, Helper.FLIP)) {
            if (flip == null) {
                val sensors = context.getSystemService(SensorManager::class.java)
                flip = FlipToFocusDetector(sensors) {
                    if (!CompanionPreferences.state(context).isActive && !inCall(context)) startSession()
                }.also { it.start() }
            }
        } else {
            flip?.stop()
            flip = null
        }
        if (enabled(context, Helper.EARBUDS)) {
            if (earbuds == null) {
                earbuds = EarbudsFlowTrigger(context) { message ->
                    notify(context, EARBUDS_ID, message, offerSession = true)
                }.also {
                    it.startListening(
                        isFocusAlreadyActiveProvider = { CompanionPreferences.state(context).isActive },
                        isInCallProvider = { inCall(context) },
                        isBedtimeNowProvider = {
                            BedtimeManager(context).getBedtimeSchedule().isCurrentlyBedtime(System.currentTimeMillis())
                        },
                    )
                }
            }
        } else {
            earbuds?.stopListening()
            earbuds = null
        }
    }

    companion object {
        private const val PREFS = "hunch_helpers"
        private const val CHANNEL = "hunch_nudges"
        private const val PICKUP_ID = 2001
        internal const val EARBUDS_ID = 2002

        fun enabled(context: Context, helper: Helper): Boolean =
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(helper.name, false)

        fun setEnabled(context: Context, helper: Helper, on: Boolean) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(helper.name, on).apply()
        }

        /** Hunch stays out of the way while the person is on a call. */
        fun inCall(context: Context): Boolean =
            context.getSystemService(AudioManager::class.java)
                ?.let { CallAutoPauseMonitor.isCallMode(it.mode) } == true

        internal fun startSession() {
            runCatching {
                DhyanApplication.syncManager.startFocusSession(CompanionPreferences.QUICK_SESSION_MINUTES, "coding")
            }
        }

        private fun notify(context: Context, id: Int, message: String, offerSession: Boolean) {
            val manager = context.getSystemService(NotificationManager::class.java) ?: return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                manager.createNotificationChannel(
                    NotificationChannel(CHANNEL, "Suggestions", NotificationManager.IMPORTANCE_DEFAULT)
                )
            }
            val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                android.app.Notification.Builder(context, CHANNEL)
            } else {
                @Suppress("DEPRECATION")
                android.app.Notification.Builder(context)
            }
            builder.setSmallIcon(android.R.drawable.ic_menu_info_details)
                .setContentTitle(context.getString(R.string.notif_title))
                .setContentText(message)
                .setStyle(android.app.Notification.BigTextStyle().bigText(message))
                .setAutoCancel(true)
            if (offerSession) {
                val start = PendingIntent.getBroadcast(
                    context, id, Intent(context, StartSessionReceiver::class.java),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                )
                @Suppress("DEPRECATION")
                builder.addAction(0, "Start 25 min", start)
            }
            runCatching { manager.notify(id, builder.build()) }
        }
    }
}

/** The "Start 25 min" button on a suggestion. */
class StartSessionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        context.getSystemService(NotificationManager::class.java)?.cancel(SmartHelpers.EARBUDS_ID)
        SmartHelpers.startSession()
    }
}
