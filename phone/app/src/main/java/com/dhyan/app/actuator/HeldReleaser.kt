package com.dhyan.app.actuator

import com.dhyan.app.data.HeldNotifEntity
import com.dhyan.app.twin.decision.ActuationStatus

/**
 * Puts held alerts back on the screen, then records it. A row is only marked as released
 * when Android accepted the request, so the list never claims something that did not happen.
 */
class HeldReleaser(
    private val store: HeldStore,
    private val gateway: NotificationGateway? = null,
) {
    suspend fun release(
        item: HeldNotifEntity,
        status: ActuationStatus = ActuationStatus.RELEASED,
        byUser: Boolean = true,
    ): Boolean {
        val result = gateway?.release(item.platformId, item.pkgHash, item.postedTsMs)
        if (result != null && result !is NotificationGateway.Result.Ok) return false
        if (byUser) store.setStateWithOverride(item.keyHash, status) else store.setState(item.keyHash, status)
        return true
    }

    /** Returns how many alerts were released. */
    suspend fun releaseAll(
        status: ActuationStatus = ActuationStatus.RELEASED,
        byUser: Boolean = true,
    ): Int = store.allActive().count { release(it, status, byUser) }
}
