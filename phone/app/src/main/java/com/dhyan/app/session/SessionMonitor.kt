package com.dhyan.app.session

import android.content.Context
import com.dhyan.app.actuator.HeldReleaser
import com.dhyan.app.privacy.LedgerCount
import com.dhyan.app.privacy.PrivacyLedgerManager
import com.dhyan.app.qs.CompanionPreferences
import com.dhyan.app.safety.HoldPolicy
import com.dhyan.app.twin.model.ContextSnapshot
import com.dhyan.app.twin.model.DeclaredSession
import com.dhyan.app.widget.HunchFlowWidgetProvider
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

/**
 * Follows the focus session wherever it was started (app, tile, widget or laptop):
 * keeps the tile and widget honest, ends the session on time, counts the minutes,
 * and brings held alerts back when it is over.
 */
class SessionMonitor(
    private val context: Context,
    private val releaser: HeldReleaser,
    private val endLocalSession: () -> Unit,
) {
    fun start(scope: CoroutineScope, snapshots: StateFlow<ContextSnapshot?>) {
        scope.launch {
            var running: DeclaredSession? = null
            snapshots.map { it?.declaredSession }.distinctUntilChanged().collectLatest { session ->
                val now = System.currentTimeMillis()
                val endMs = HoldPolicy.activeSessionEndMs(session, now)
                val previous = running
                if (previous != null && (endMs == null || previous.startedTs != session?.startedTs)) {
                    running = null
                    finish(previous, now, replaced = endMs != null)
                }
                CompanionPreferences.setSession(context, session.takeIf { endMs != null })
                if (session != null && endMs != null) {
                    running = session
                    while (System.currentTimeMillis() < endMs) {
                        delay((endMs - System.currentTimeMillis()).coerceIn(1L, 60_000L))
                        HunchFlowWidgetProvider.refresh(context)
                    }
                    running = null
                    finish(session, endMs, replaced = false)
                    CompanionPreferences.setSession(context, null)
                    endLocalSession()
                }
            }
        }
    }

    private suspend fun finish(session: DeclaredSession, nowMs: Long, replaced: Boolean) {
        PrivacyLedgerManager.getInstance(context).add(LedgerCount.FOCUS_MINUTE, focusedMinutes(session, nowMs))
        if (!replaced) releaser.releaseAll(byUser = false)
        HunchFlowWidgetProvider.refresh(context)
    }

    companion object {
        /** Whole minutes actually spent, never more than planned. */
        fun focusedMinutes(session: DeclaredSession, endedMs: Long): Int {
            if (!session.plannedMin.isFinite()) return 0
            val elapsed = (endedMs - session.startedTs) / 60_000L
            return elapsed.coerceIn(0L, session.plannedMin.toLong().coerceAtLeast(0L)).toInt()
        }
    }
}
