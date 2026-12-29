package com.dhyan.app.ui.shield

import androidx.compose.material3.MaterialTheme
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.dhyan.app.DhyanApplication
import com.dhyan.app.collectors.A11yCollector
import com.dhyan.app.ui.components.PastelSquircleCard
import com.dhyan.app.ui.components.PastelTone
import com.dhyan.app.ui.components.StatusPillBadge
import com.dhyan.app.ui.pet.DhyanPetCharacter
import com.dhyan.app.ui.pet.PetEmotion
import com.dhyan.app.ui.pet.toFacialParams
import com.dhyan.app.ui.theme.DhyanTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

class FocusShieldActivity : ComponentActivity() {

    companion object {
        const val EXTRA_BLOCKED_APP = "extra_blocked_app"
        const val EXTRA_REASON = "extra_reason"
        const val EXTRA_TASK_NAME = "extra_task_name"
        const val EXTRA_REMAINING_MIN = "extra_remaining_min"
    }

    /** The blocked app is still open underneath, so leaving this screen has to go home. */
    private fun leaveBlockedApp() {
        startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        finish()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        recreate()
    }

    /** The countdown and the blocked app are only true for this moment, so a screen left behind is closed. */
    override fun onStop() {
        super.onStop()
        if (!isChangingConfigurations) finish()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        onBackPressedDispatcher.addCallback(this) { leaveBlockedApp() }

        val blockedApp = intent.getStringExtra(EXTRA_BLOCKED_APP) ?: "App"
        val reason = intent.getStringExtra(EXTRA_REASON) ?: "app_restricted"
        val taskName = intent.getStringExtra(EXTRA_TASK_NAME) ?: "Focus"
        val remainingMin = intent.getIntExtra(EXTRA_REMAINING_MIN, 25)

        setContent {
            DhyanTheme {
                FocusShieldContent(
                    blockedApp = blockedApp,
                    reason = reason,
                    taskName = taskName,
                    remainingMin = remainingMin,
                    onReturnToFocus = ::leaveBlockedApp,
                    onMindfulPause = {
                        A11yCollector.grantMindfulPause(60_000L)
                        finish()
                    },
                    onEndSessionEarly = {
                        CoroutineScope(Dispatchers.IO).launch {
                            runCatching {
                                DhyanApplication.syncManager.endFocusSession()
                            }
                        }
                        finish()
                    }
                )
            }
        }
    }
}

@Composable
fun FocusShieldContent(
    blockedApp: String,
    reason: String,
    taskName: String,
    remainingMin: Int,
    onReturnToFocus: () -> Unit,
    onMindfulPause: () -> Unit,
    onEndSessionEarly: () -> Unit
) {
    var showEndConfirm by remember { mutableStateOf(false) }

    // Box Breathing State
    var breathingActive by remember { mutableStateOf(false) }
    var breathPhase by remember { mutableIntStateOf(0) } // 0: Inhale, 1: Hold, 2: Exhale, 3: Hold
    var breathSeconds by remember { mutableIntStateOf(4) }
    var completedCycles by remember { mutableIntStateOf(0) }

    // Intentional 2.5s Press-and-Hold Friction State
    var holdProgress by remember { mutableFloatStateOf(0f) }
    var isHolding by remember { mutableStateOf(false) }

    // Box Breathing loop
    LaunchedEffect(breathingActive) {
        if (!breathingActive) return@LaunchedEffect
        while (isActive && breathingActive) {
            for (sec in 4 downTo 1) {
                breathSeconds = sec
                delay(1000L)
            }
            breathPhase = (breathPhase + 1) % 4
            if (breathPhase == 0) {
                completedCycles++
            }
        }
    }

    // Intentional hold counter loop
    LaunchedEffect(isHolding) {
        if (!isHolding) {
            holdProgress = 0f
            return@LaunchedEffect
        }
        val startTime = System.currentTimeMillis()
        while (isHolding) {
            val elapsed = System.currentTimeMillis() - startTime
            holdProgress = (elapsed / 2500f).coerceIn(0f, 1f)
            if (holdProgress >= 1f) {
                onMindfulPause()
                break
            }
            delay(50L)
        }
    }

    // Smooth Pet Breathing Scaling
    val petScale by animateFloatAsState(
        targetValue = if (!breathingActive) 1f else when (breathPhase) {
            0 -> 1.32f // Inhale
            1 -> 1.32f // Hold
            2 -> 0.82f // Exhale
            else -> 0.82f // Rest
        },
        animationSpec = tween(durationMillis = if (breathingActive) 3800 else 600),
        label = "petScale"
    )

    val isBedtime = reason == "bedtime_guardian"
    // Long scrolling can be interrupted without a session, and then there is nothing to count down or end.
    val hasSession = taskName.isNotBlank() && remainingMin > 0

    val currentEmotion = when {
        isBedtime -> PetEmotion.SLEEPY
        breathingActive -> PetEmotion.MEDITATING
        else -> PetEmotion.CURIOUS
    }

    if (showEndConfirm) {
        AlertDialog(
            onDismissRequest = { showEndConfirm = false },
            title = { Text("End focus session early?") },
            text = { Text("Blocked apps open again and held alerts come back now.") },
            confirmButton = {
                Button(
                    shape = MaterialTheme.shapes.small, onClick = {
                        showEndConfirm = false
                        onEndSessionEarly()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error)
                ) {
                    Text("End session")
                }
            },
            dismissButton = {
                TextButton(onClick = { showEndConfirm = false }) {
                    Text("Stay in focus")
                }
            }
        )
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background
    ) { insets ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(insets)
                .verticalScroll(rememberScrollState())
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(20.dp)
        ) {
            Spacer(Modifier.height(12.dp))

            // 1. Frosted Cloud Spirit Character Stage with Breathing Physics
            Box(
                modifier = Modifier.size(130.dp),
                contentAlignment = Alignment.Center
            ) {
                DhyanPetCharacter(
                    emotion = currentEmotion,
                    facialParams = currentEmotion.toFacialParams(false),
                    isBlinking = false,
                    lookTarget = Offset(65f, 65f),
                    petCenter = Offset(65f, 65f),
                    scaleX = petScale,
                    scaleY = petScale,
                    speechBubble = null,
                    modifier = Modifier.size(130.dp)
                )
            }

            // 2. Editorial Headline
            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                if (isBedtime) {
                    Text(
                        text = buildAnnotatedString {
                            append("time to rest.\n")
                            pushStyle(SpanStyle(fontWeight = FontWeight.Bold))
                            append("goodnight."); pop()
                        },
                        style = MaterialTheme.typography.displayLarge,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                } else {
                    Text(
                        text = buildAnnotatedString {
                            append("one. two.\n")
                            pushStyle(SpanStyle(fontWeight = FontWeight.Bold))
                            append("pause."); pop()
                        },
                        style = MaterialTheme.typography.displayLarge,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                }
            }

            // 3. Bento Shield Card
            PastelSquircleCard(
                tone = if (isBedtime) PastelTone.LAVENDER else PastelTone.SAGE,
                modifier = Modifier.fillMaxWidth()
            ) {
                StatusPillBadge(
                    text = if (isBedtime) "Your bedtime" else if (hasSession) "Focus session" else "Scrolling break",
                    active = true
                )

                val title = when (reason) {
                    "bedtime_guardian" -> "It is past your bedtime"
                    "doomscroll_detected" -> "You have been scrolling for a while"
                    else -> "Not during this session"
                }

                val body = when (reason) {
                    "bedtime_guardian" -> "The feed has been open for eight minutes. Put the phone down and rest."
                    "doomscroll_detected" -> "The feed has been open for fifteen minutes. Take a short break before you decide to go back."
                    else -> "${blockedApp.replaceFirstChar { it.uppercase() }} apps stay closed until your ${taskName.lowercase()} session ends."
                }

                Text(title, style = MaterialTheme.typography.titleLarge)
                Text(body, style = MaterialTheme.typography.bodyLarge)

                if (hasSession) Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        run {
                            Text(
                                text = "$remainingMin min",
                                style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.Bold)
                            )
                            Text(
                                text = "left in your ${taskName.lowercase()} session",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }

            // 4. Interactive Box Breathing Reset Card
            PastelSquircleCard(
                tone = PastelTone.SKY,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Box breathing",
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold)
                        )
                        Text(
                            text = if (!breathingActive) {
                                "Four slow counts in, hold, out, hold"
                            } else {
                                when (breathPhase) {
                                    0 -> "Inhale slowly (${breathSeconds}s)..."
                                    1 -> "Hold gently (${breathSeconds}s)..."
                                    2 -> "Exhale smoothly (${breathSeconds}s)..."
                                    else -> "Rest before next breath (${breathSeconds}s)..."
                                }
                            },
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                    Button(
                        shape = MaterialTheme.shapes.small, onClick = {
                            breathingActive = !breathingActive
                            if (!breathingActive) {
                                breathPhase = 0
                                breathSeconds = 4
                            }
                        },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (breathingActive) MaterialTheme.colorScheme.errorContainer else MaterialTheme.colorScheme.primaryContainer,
                            contentColor = if (breathingActive) MaterialTheme.colorScheme.onErrorContainer else MaterialTheme.colorScheme.onPrimaryContainer
                        )
                    ) {
                        Text(if (breathingActive) "Stop" else "Breathe")
                    }
                }

                if (breathingActive) {
                    LinearProgressIndicator(
                        progress = { (4 - breathSeconds + 1) / 4f },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(6.dp)
                            .clip(RoundedCornerShape(3.dp))
                    )
                    Text(
                        text = "Completed cycles: $completedCycles",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            Spacer(Modifier.height(16.dp))

            // 5. Actions & Friction Controls
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(12.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                // Return to Focus CTA
                Button(
                    onClick = onReturnToFocus,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(56.dp),
                    shape = RoundedCornerShape(6.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.primary,
                        contentColor = MaterialTheme.colorScheme.onPrimary
                    )
                ) {
                    Text(
                        text = if (isBedtime) "Close and rest" else if (hasSession) "Back to focus" else "Close",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold)
                    )
                }

                // Intentional 2.5s Friction Button ("Need this for work?")
                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp)
                        .pointerInput(Unit) {
                            detectTapGestures(
                                onPress = {
                                    isHolding = true
                                    tryAwaitRelease()
                                    isHolding = false
                                }
                            )
                        }
                ) {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.CenterStart) {
                        if (holdProgress > 0f) {
                            Box(
                                modifier = Modifier
                                    .fillMaxHeight()
                                    .fillMaxWidth(holdProgress)
                                    .background(Color(0xFF6FD3FF).copy(alpha = 0.35f))
                            )
                        }
                        Text(
                            text = if (isHolding) "Keep holding…" else "Hold to allow it for one minute",
                            modifier = Modifier.fillMaxWidth(),
                            textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium)
                        )
                    }
                }

                // Emergency Exit
                if (hasSession) {
                    TextButton(
                        onClick = { showEndConfirm = true }
                    ) {
                        Text(
                            text = "End session early",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.outline
                        )
                    }
                }
            }
            Spacer(Modifier.height(32.dp))
        }
    }
}
