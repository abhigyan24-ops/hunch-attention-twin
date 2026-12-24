package com.dhyan.app.safety

import com.dhyan.app.twin.decision.PolicyMode
import com.dhyan.app.twin.decision.PolicySettings
import com.dhyan.app.twin.model.DeclaredSession

/** The one place that decides whether an alert may be taken off the screen. */
object HoldPolicy {
    const val DEFAULT_HOLD_MINUTES = 15.0

    /** End of [session] in epoch ms, or null when it has not started or is already over. */
    fun activeSessionEndMs(session: DeclaredSession?, nowMs: Long): Long? {
        if (session == null || !session.plannedMin.isFinite() || session.plannedMin <= 0.0) return null
        val endMs = session.startedTs + (session.plannedMin * 60_000.0).toLong()
        return endMs.takeIf { session.startedTs <= nowMs && nowMs < endMs }
    }

    /**
     * - The emergency stop and protected alerts always win.
     * - A focus session the user started holds alerts in every mode, because they asked for it.
     * - Without a session, only Live mode may hold. Off and Dry run never touch an alert.
     */
    fun shouldHold(
        settings: PolicySettings,
        isProtected: Boolean,
        sessionActive: Boolean,
        modelWantsHold: Boolean,
        inferredDeepFocus: Boolean,
    ): Boolean = when {
        settings.killSwitch || isProtected -> false
        sessionActive -> true
        settings.mode != PolicyMode.LIVE -> false
        else -> modelWantsHold || inferredDeepFocus
    }

    /** Hold until the session ends, otherwise for as long as the model asked. */
    fun holdMs(decisionMinutes: Double?, sessionEndMs: Long?, nowMs: Long): Long {
        val requested = sessionEndMs?.minus(nowMs)
            ?: ((decisionMinutes?.takeIf { it.isFinite() } ?: DEFAULT_HOLD_MINUTES) * 60_000.0).toLong()
        return requested.coerceAtLeast(60_000L)
    }
}
