package com.dhyan.app.ingest

import java.security.MessageDigest

/**
 * Names one alert so it can be recognised again.
 *
 * Android gives a snoozed alert a new post time when it returns, so the post time cannot be part of
 * the name. The time the app itself put on the alert stays the same, and changes when the app
 * replaces the alert with a newer one.
 */
object AlertIdentity {
    /** Android can report the same alert twice within moments of posting it. */
    const val SAME_POST_MS = 2_000L

    fun hash(pkg: String, id: Int, tag: String?, alertTimeMs: Long, postTimeMs: Long, senderHash: String?): String {
        val time = if (alertTimeMs > 0) alertTimeMs else postTimeMs
        val raw = "$pkg|$id|${tag ?: ""}|$time|${senderHash ?: ""}"
        return MessageDigest.getInstance("SHA-256").digest(raw.toByteArray(Charsets.UTF_8))
            .take(8).joinToString("") { "%02x".format(it) }
    }
}

/** Remembers the most recent names. Adding a known one returns false. */
class RecentAlerts(private val capacity: Int = 500) {
    private val names = LinkedHashSet<String>()

    @Synchronized fun add(name: String): Boolean {
        if (!names.add(name)) return false
        if (names.size > capacity) names.iterator().run { next(); remove() }
        return true
    }
}
