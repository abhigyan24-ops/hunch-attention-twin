package com.dhyan.app.ingest

import android.content.pm.ApplicationInfo
import com.dhyan.app.safety.SafetyValidation
import com.dhyan.app.twin.decision.NotificationFacts
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** The collectors, the decision pipeline and the shared contract must use the same words. */
class CategoryVocabularyTest {

    private val spec: String = generateSequence(File("").absoluteFile) { it.parentFile }
        .map { File(it, "core-spec/categories.json") }.first { it.exists() }.readText()

    private fun words(key: String): Set<String> =
        Regex("\"$key\"\\s*:\\s*\\[([^\\]]*)]").find(spec)!!.groupValues[1]
            .split(',').map { it.trim().trim('"') }.toSet()

    private val samples = listOf(
        "com.whatsapp", "com.instagram.android", "com.google.android.youtube", "com.spotify.music",
        "com.android.chrome", "com.phonepe.app", "com.flipkart.android", "com.android.settings",
        "com.google.android.apps.docs", "com.inshorts.android", "org.example.unheard"
    )

    @Test fun `every category and surface comes from the shared list`() {
        samples.forEach { pkg ->
            val category = AppCategorizer.categorize(pkg)
            assertTrue("$pkg -> $category", category in words("categories"))
            assertTrue(Normalizer.surfaceForCat(category) in words("surfaces"))
        }
        (-1..8).forEach { assertTrue(AppCategorizer.fromAndroidCategory(it) in words("categories")) }
    }

    @Test fun `the pipeline accepts what the collector produces`() {
        samples.forEach { pkg ->
            val norm = Normalizer.normalizeNotif(pkg, null, null, "salt", 1_000L, false)
            val facts = NotificationFacts(
                keyHash = "k", postedTsMs = 1_000L, pkg = pkg, appCat = norm.appCat, notifCat = norm.notifCat,
                senderHash = null, isVip = false, urgencyScore = 0.0, hasReplyAction = false, isMessagingStyle = false,
                repeatCount5m = 0, isOtpLike = false, hasEmergencyKeyword = false
            )
            assertTrue(pkg, SafetyValidation.factsValid(facts, 1_000L))
        }
    }

    @Test fun `android's own category fills the gaps`() {
        assertEquals("games", AppCategorizer.fromAndroidCategory(ApplicationInfo.CATEGORY_GAME))
        assertEquals("unknown", AppCategorizer.fromAndroidCategory(ApplicationInfo.CATEGORY_UNDEFINED))
    }
}
