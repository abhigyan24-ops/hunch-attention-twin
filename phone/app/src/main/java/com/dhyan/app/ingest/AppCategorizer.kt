package com.dhyan.app.ingest

import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.os.Build
import java.security.MessageDigest

/**
 * App package → attention category mapper.
 *
 * Privacy: resolves categories only. Package names are never stored in events — only categories.
 * Unknown packages fall back to "other".
 */
object AppCategorizer {

    /** Canonical category strings (wire format). */
    /**
     * App categories. The values are the ones in core-spec/categories.json. The decision pipeline and
     * the sync contract reject any other word, so never invent one here.
     */
    object Cat {
        const val SOCIAL    = "social"
        const val COMMS     = "communication"
        const val DOCS      = "docs"
        const val VIDEO     = "video"
        const val MUSIC     = "music"
        const val GAMES     = "games"
        const val NEWS      = "news"
        const val SHOPPING  = "shopping"
        const val UTILITY   = "utility"
        const val SYSTEM    = "system"
        const val UNKNOWN   = "unknown"
    }

    /** Bundled prefix/package → category map. Extended at runtime via Room app_labels. */
    private val BUNDLED: Map<String, String> = mapOf(
        // Social
        "com.instagram.android"       to Cat.SOCIAL,
        "com.facebook.katana"         to Cat.SOCIAL,
        "com.twitter.android"         to Cat.SOCIAL,
        "com.reddit.frontpage"        to Cat.SOCIAL,
        "com.snapchat.android"        to Cat.SOCIAL,
        "com.zhiliaoapp.musically"    to Cat.SOCIAL, // TikTok
        "com.ss.android.ugc.trill"    to Cat.SOCIAL,
        "com.pinterest"               to Cat.SOCIAL,
        "com.linkedin.android"        to Cat.SOCIAL,

        // Comms / messaging
        "com.whatsapp"                to Cat.COMMS,
        "com.whatsapp.w4b"            to Cat.COMMS,
        "org.telegram.messenger"      to Cat.COMMS,
        "org.thoughtcrime.securesms"  to Cat.COMMS, // Signal
        "com.google.android.gm"       to Cat.COMMS, // Gmail
        "com.microsoft.teams"         to Cat.COMMS,
        "com.discord"                 to Cat.COMMS,
        "com.slack"                   to Cat.COMMS,
        "com.google.android.apps.messaging" to Cat.COMMS,
        "com.android.mms"             to Cat.COMMS,

        // Productivity
        "com.microsoft.office.word"   to Cat.DOCS,
        "com.microsoft.office.excel"  to Cat.DOCS,
        "com.microsoft.office.powerpoint" to Cat.DOCS,
        "com.google.android.apps.docs" to Cat.DOCS,
        "com.google.android.apps.sheets" to Cat.DOCS,
        "com.google.android.apps.slides" to Cat.DOCS,
        "com.todoist.android"         to Cat.DOCS,
        "com.ticktick.task"           to Cat.DOCS,
        "com.notion.android"          to Cat.DOCS,
        "com.evernote"                to Cat.DOCS,

        // Entertainment
        "com.google.android.youtube"  to Cat.VIDEO,
        "com.netflix.mediaclient"     to Cat.VIDEO,
        "com.spotify.music"           to Cat.MUSIC,
        "com.amazon.avod.thirdpartyclient" to Cat.VIDEO,
        "com.disney.disneyplus"       to Cat.VIDEO,
        "com.twitch.android.app"      to Cat.VIDEO,

        // Browser
        "com.android.chrome"          to Cat.UTILITY,
        "org.mozilla.firefox"         to Cat.UTILITY,
        "com.microsoft.emmx"          to Cat.UTILITY,
        "com.opera.browser"           to Cat.UTILITY,
        "com.brave.browser"           to Cat.UTILITY,

        // News
        "com.google.android.apps.magazines" to Cat.NEWS, // Google News
        "flipboard.app"               to Cat.NEWS,
        "com.inshorts.android"        to Cat.NEWS,

        // Health
        "com.google.android.apps.fitness" to Cat.UTILITY,
        "com.fitbit.FitbitMobile"     to Cat.UTILITY,

        // Shopping
        "com.amazon.mShop.android.shopping" to Cat.SHOPPING,
        "com.flipkart.android"        to Cat.SHOPPING,
        "in.myntra.android"           to Cat.SHOPPING,

        // Finance
        "net.one97.paytm"             to Cat.UTILITY,
        "com.phonepe.app"             to Cat.UTILITY,
        "com.google.android.apps.nbu.paisa.user" to Cat.UTILITY,

        // System
        "com.android.settings"        to Cat.SYSTEM,
        "com.android.systemui"        to Cat.SYSTEM,
        "com.oppo.launcher"           to Cat.SYSTEM,
        "com.coloros.launcher"        to Cat.SYSTEM,
    )

    fun categorize(pkg: String): String = BUNDLED[pkg] ?: inferFromPrefix(pkg)

    /** As above, and asks Android how the app describes itself when it is not in the bundled list. */
    fun categorize(pkg: String, packageManager: PackageManager): String {
        val known = categorize(pkg)
        if (known != Cat.UNKNOWN || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return known
        return runCatching { fromAndroidCategory(packageManager.getApplicationInfo(pkg, 0).category) }
            .getOrDefault(Cat.UNKNOWN)
    }

    internal fun fromAndroidCategory(category: Int): String = when (category) {
        ApplicationInfo.CATEGORY_GAME -> Cat.GAMES
        ApplicationInfo.CATEGORY_AUDIO -> Cat.MUSIC
        ApplicationInfo.CATEGORY_VIDEO -> Cat.VIDEO
        ApplicationInfo.CATEGORY_SOCIAL -> Cat.SOCIAL
        ApplicationInfo.CATEGORY_NEWS -> Cat.NEWS
        ApplicationInfo.CATEGORY_IMAGE, ApplicationInfo.CATEGORY_MAPS -> Cat.UTILITY
        ApplicationInfo.CATEGORY_PRODUCTIVITY -> Cat.DOCS
        else -> Cat.UNKNOWN
    }

    private fun inferFromPrefix(pkg: String): String = when {
        pkg.startsWith("com.google.android.gm")   -> Cat.COMMS
        pkg.startsWith("com.microsoft")            -> Cat.DOCS
        pkg.startsWith("com.android")              -> Cat.SYSTEM
        pkg.startsWith("com.coloros")              -> Cat.SYSTEM
        pkg.startsWith("com.oppo")                 -> Cat.SYSTEM
        else                                       -> Cat.UNKNOWN
    }

    /**
     * Produces a salted SHA-256 hash of a sender string (contact name, phone, account id).
     * Used to identify VIP senders without storing identifiable data.
     *
     * @param raw    Raw sender string (e.g. phone number or display name).
     * @param salt   Per-install random salt (stored in SettingsEntity).
     * @return 16-hex-char prefix of SHA-256(salt + "|" + raw).
     */
    fun senderHash(raw: String, salt: String): String {
        val input = "$salt|$raw"
        val digest = MessageDigest.getInstance("SHA-256").digest(input.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }.take(16)
    }
}
