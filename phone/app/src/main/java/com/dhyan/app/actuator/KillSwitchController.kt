package com.dhyan.app.actuator

import com.dhyan.app.actuator.release.ReleaseJobScheduler
import com.dhyan.app.twin.decision.ActuationStatus

/**
 * Kill switch: immediately fails open all active held notifications
 * and cancels all pending release jobs.
 *
 * Effects are enqueued as a coroutine — never blocks the calling thread.
 */
class KillSwitchController(
    private val heldStore: HeldStore,
    private val releaseJobScheduler: ReleaseJobScheduler,
    gateway: NotificationGateway? = null
) {
    private val releaser = HeldReleaser(heldStore, gateway)

    /** Returns number of items released (for UI feedback). */
    suspend fun activate(): Int {
        val released = releaser.releaseAll(ActuationStatus.FAILED_OPEN, byUser = false)
        // Anything Android would not give back yet still needs its timer.
        if (heldStore.allActive().isEmpty()) releaseJobScheduler.cancelAll()
        return released
    }
}
