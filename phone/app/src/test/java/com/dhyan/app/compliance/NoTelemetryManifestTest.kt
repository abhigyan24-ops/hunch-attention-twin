package com.dhyan.app.compliance

import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Google's ML Kit (the QR scanner) brings a transport that uploads usage statistics.
 * Hunch promises no telemetry, so the manifest must strip that transport out.
 */
class NoTelemetryManifestTest {

    private val manifest: String by lazy {
        var dir = File(System.getProperty("user.dir") ?: ".")
        while (!File(dir, "src/main/AndroidManifest.xml").exists() && dir.parentFile != null) dir = dir.parentFile!!
        File(dir, "src/main/AndroidManifest.xml").readText()
    }

    @Test
    fun manifest_removesTheStatisticsUploader() {
        val prefix = "com.google.android.datatransport.runtime"
        listOf(
            "service" to "$prefix.backends.TransportBackendDiscovery",
            "service" to "$prefix.scheduling.jobscheduling.JobInfoSchedulerService",
            "receiver" to "$prefix.scheduling.jobscheduling.AlarmManagerSchedulerBroadcastReceiver",
        ).forEach { (tag, name) ->
            val removal = Regex("<$tag\\s+android:name=\"${Regex.escape(name)}\"\\s+tools:node=\"remove\"\\s*/>")
            assertTrue("$name must be removed from the merged manifest", removal.containsMatchIn(manifest))
        }
    }
}
