package com.dhyan.app.actuator

import android.app.Notification
import android.service.notification.NotificationListenerService
import java.util.concurrent.ConcurrentHashMap

/**
 * Production implementation. The ONLY file in the codebase that may cancel or snooze
 * notifications (enforced by check-actuator-contract.mjs).
 *
 * Only a connected notification listener can act on other apps' alerts. When it is not
 * connected every call reports [NotificationGateway.Result.Failed], so callers leave the alert alone.
 */
class AndroidNotificationGateway : NotificationGateway {

    companion object {
        @Volatile var listenerService: NotificationListenerService? = null
        val platformKeys = ConcurrentHashMap<String, String>()
        private const val RETURN_NOW_MS = 1L
    }

    private fun withListener(block: (NotificationListenerService) -> Unit): NotificationGateway.Result {
        val listener = listenerService ?: return NotificationGateway.Result.Failed("listener_not_connected")
        return runCatching { block(listener) }.fold(
            onSuccess = { NotificationGateway.Result.Ok },
            onFailure = { NotificationGateway.Result.Failed(it.javaClass.simpleName) },
        )
    }

    override fun cancel(
        keyHash: String, platformId: Int, packageName: String, timeoutMs: Long
    ): NotificationGateway.Result = withListener { it.cancelNotification(platformKeys[keyHash] ?: keyHash) }

    override fun snooze(
        keyHash: String, platformId: Int, packageName: String,
        snoozeDurationMs: Long, timeoutMs: Long
    ): NotificationGateway.Result = withListener {
        it.snoozeNotification(platformKeys[keyHash] ?: keyHash, snoozeDurationMs)
    }

    /** Android has no "unsnooze" for listeners. Snoozing again for a moment brings the alert back. */
    override fun release(platformId: Int, pkgHash: String, postedTsMs: Long): NotificationGateway.Result =
        withListener { listener ->
            val snoozed = listener.snoozedNotifications.orEmpty()
            val item = snoozed.firstOrNull {
                it.id == platformId && it.postTime == postedTsMs && it.packageName.hashCode().toString() == pkgHash
            } ?: return@withListener
            listener.snoozeNotification(item.key, RETURN_NOW_MS)
            // The hidden summary of its group comes back with it.
            snoozed.filter {
                it.key != item.key && it.groupKey == item.groupKey &&
                    it.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0
            }.forEach { listener.snoozeNotification(it.key, RETURN_NOW_MS) }
        }
}
