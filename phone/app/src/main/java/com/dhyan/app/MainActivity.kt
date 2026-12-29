package com.dhyan.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.core.content.ContextCompat
import com.dhyan.app.ingest.DhyanForegroundService
import com.dhyan.app.onboarding.ProgressiveTrustManager
import com.dhyan.app.twin.model.DeclaredSession
import androidx.compose.runtime.LaunchedEffect
import com.dhyan.app.ui.DhyanMainScreen
import com.dhyan.app.ui.model.LiveContextHolder
import com.dhyan.app.ui.model.ModeChoice
import com.dhyan.app.ui.pet.DhyanPetOverlay
import com.dhyan.app.ui.pet.PetDistractionController
import com.dhyan.app.ui.theme.DhyanTheme
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.isActive

class MainActivity : ComponentActivity() {
    override fun onResume() {
        super.onResume()
        startCollectorsIfAllowed(this)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        ModeChoice.load(this)
        setContent {
            // The snapshot changes several times a second. Only the session matters here, so follow only
            // that. Otherwise the whole screen would be rebuilt each time.
            val session by remember {
                LiveContextHolder.snapshot.map { it?.declaredSession }.distinctUntilChanged()
            }.collectAsState(initial = null)
            // The existing fused session includes local phone and fresh laptop declarations.
            // This UI-only expiry check never creates a session or records focus/meditation.
            val taskActive by produceState(initialValue = false, key1 = session) {
                while (isActive) {
                    val now = System.currentTimeMillis()
                    val currentSession = LiveContextHolder.currentSnapshot()?.declaredSession
                    value = isPetTaskActive(currentSession, now)
                    val endMs = currentSession?.let { it.startedTs.toDouble() + it.plannedMin * 60_000.0 }
                    if (endMs == null || !endMs.isFinite() || now.toDouble() >= endMs) break
                    delay(1000L)
                }
            }
            val task = LiveContextHolder.currentSnapshot()?.declaredSession?.task?.wire
            val mode = ModeChoice.active(task)
            LaunchedEffect(mode) { ModeChoice.applyTo(PetDistractionController.getInstance(applicationContext), task) }
            DhyanTheme(mode = mode) {
                DhyanPetOverlay(isTaskActive = taskActive) {
                    DhyanMainScreen()
                }
            }
        }
    }
}

/** The service is only useful, and only started, once the user has granted access to something it can watch. */
private fun startCollectorsIfAllowed(activity: ComponentActivity) {
    val access = ProgressiveTrustManager(activity).status()
    if (!access.notificationAccess && !access.usageAccess) return
    runCatching {
        ContextCompat.startForegroundService(activity, Intent(activity, DhyanForegroundService::class.java))
    }
}

/** Only an explicitly declared, started and unexpired task activates the companion. */
internal fun isPetTaskActive(session: DeclaredSession?, nowMs: Long): Boolean {
    if (session == null || nowMs < 0L || session.startedTs < 0L ||
        nowMs < session.startedTs || !session.plannedMin.isFinite() || session.plannedMin <= 0.0
    ) return false
    val durationMs = session.plannedMin * 60_000.0
    return durationMs.isFinite() && (nowMs - session.startedTs).toDouble() < durationMs
}
