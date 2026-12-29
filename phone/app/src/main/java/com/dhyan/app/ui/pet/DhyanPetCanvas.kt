package com.dhyan.app.ui.pet

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.platform.LocalInspectionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive

private const val FRAME_MS = 83L
private const val SETTLE_SECONDS = 6f

/** Pip as a small piece of hardware: a dot matrix panel. The look and gaze inputs are kept for callers. */
@Composable
fun DhyanPetCharacter(
    emotion: PetEmotion,
    facialParams: PetFacialParams,
    isBlinking: Boolean,
    lookTarget: Offset,
    petCenter: Offset,
    scaleX: Float,
    scaleY: Float,
    speechBubble: PetSpeechBubble?,
    modifier: Modifier = Modifier
) {
    val preview = LocalInspectionMode.current
    var bubbleContent by remember { mutableStateOf(speechBubble) }
    var bubbleVisible by remember { mutableStateOf(speechBubble != null) }
    val measurer = rememberTextMeasurer()
    LaunchedEffect(speechBubble) {
        bubbleVisible = speechBubble != null
        if (speechBubble != null) {
            bubbleContent = speechBubble
            if (!preview) {
                delay(speechBubble.durationMs.coerceAtLeast(0L))
                bubbleVisible = false
            }
        }
    }
    val time = rememberMatrixTime(emotion)
    val bubbleAlpha by animateFloatAsState(if (bubbleVisible) 1f else 0f, tween(180), label = "pet speech alpha")

    Canvas(modifier.size(96.dp).semantics {
        contentDescription = "Pip, ${emotion.name.lowercase()}" +
            if (bubbleVisible) ". ${bubbleContent?.text.orEmpty()}" else ""
    }) {
        if (size.minDimension <= 0f) return@Canvas
        val shellWidth = size.width * .96f
        val shellHeight = shellWidth * .5f
        val top = Offset((size.width - shellWidth) / 2f, (size.height - shellHeight) * .66f)
        scale(scaleX.finiteOrDefault(1f).coerceIn(.5f, 1.6f), scaleY.finiteOrDefault(1f).coerceIn(.5f, 1.6f),
            top + Offset(shellWidth / 2f, shellHeight / 2f)) {
            val corner = CornerRadius(shellWidth * .09f)
            drawRoundRect(Brush.linearGradient(listOf(Color(0xFF414852), Color(0xFF15181D), Color(0xFF262B33)),
                top, top + Offset(shellWidth, shellHeight)), top, Size(shellWidth, shellHeight), corner)
            val inset = shellWidth * .05f
            val screen = top + Offset(inset, inset)
            val screenSize = Size(shellWidth - inset * 2f, shellHeight - inset * 2f)
            drawRoundRect(Color(0xFF05070A), screen, screenSize, CornerRadius(shellWidth * .05f))
            drawMatrix(matrixFrame(emotion, time, null), screen + Offset(inset * .5f, 0f),
                Size(screenSize.width - inset, screenSize.height), emotion.isAlert())
        }

        val text = bubbleContent?.text
        if (!text.isNullOrBlank() && bubbleAlpha > .001f) {
            val padX = 8.dp.toPx()
            val padY = 4.dp.toPx()
            val layout = measurer.measure(text,
                style = TextStyle(color = Color(0xFFE8EDF2), fontSize = 11.sp, fontWeight = FontWeight.Medium,
                    textAlign = TextAlign.Center),
                overflow = TextOverflow.Ellipsis, maxLines = 2,
                constraints = Constraints(maxWidth = (size.width * .95f - padX * 2f).toInt().coerceAtLeast(1)))
            val width = (layout.size.width + padX * 2f).coerceAtMost(size.width)
            val height = layout.size.height + padY * 2f
            val topLeft = Offset((size.width - width) / 2f, 0f)
            drawRoundRect(Color(0xFF13161B).copy(alpha = bubbleAlpha), topLeft,
                Size(width, height), CornerRadius(height / 3f))
            drawText(layout, color = Color(0xFFE8EDF2).copy(alpha = bubbleAlpha), topLeft = topLeft + Offset(padX, padY))
        }
    }
}

/** Animation clock in seconds. A calm panel settles after a few seconds, so an untouched app stops drawing. */
@Composable
fun rememberMatrixTime(emotion: PetEmotion): Float {
    val preview = LocalInspectionMode.current
    var time by remember { mutableFloatStateOf(0f) }
    LaunchedEffect(emotion, preview) {
        if (preview) return@LaunchedEffect
        var run = 0f
        val always = emotion == PetEmotion.DIZZY || emotion == PetEmotion.MEDITATING
        while (isActive && (always || run < SETTLE_SECONDS)) {
            delay(FRAME_MS)
            run += FRAME_MS / 1000f
            time = (time + FRAME_MS / 1000f) % 1000f
        }
    }
    return time
}

private fun Float.finiteOrDefault(default: Float): Float = if (isFinite()) this else default

@Composable
private fun SpiritPreview(emotion: PetEmotion, text: String? = null) {
    DhyanPetCharacter(emotion, emotion.toFacialParams(false), false,
        Offset(140f, 20f), Offset(80f, 90f), 1f, 1f,
        text?.let { PetSpeechBubble(it) }, Modifier.size(160.dp))
}

@Preview(name = "Curious", showBackground = true, backgroundColor = 0xFF0F172A)
@Composable private fun CuriousPreview() = SpiritPreview(PetEmotion.CURIOUS)

@Preview(name = "Happy", showBackground = true, backgroundColor = 0xFF0F172A)
@Composable private fun HappyPreview() = SpiritPreview(PetEmotion.HAPPY, "Hello!")

@Preview(name = "Love", showBackground = true, backgroundColor = 0xFF0F172A)
@Composable private fun LovePreview() = SpiritPreview(PetEmotion.LOVE, "Thank you")

@Preview(name = "Meditating", showBackground = true, backgroundColor = 0xFF0F172A)
@Composable private fun MeditatingPreview() = SpiritPreview(PetEmotion.MEDITATING, "Quiet moment")

@Preview(name = "Sleepy", showBackground = true, backgroundColor = 0xFF0F172A)
@Composable private fun SleepyPreview() = SpiritPreview(PetEmotion.SLEEPY, "Zzz...")

@Preview(name = "Dizzy", showBackground = true, backgroundColor = 0xFF0F172A)
@Composable private fun DizzyPreview() = SpiritPreview(PetEmotion.DIZZY, "Whoa...")
