package com.dhyan.app.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.dhyan.app.ui.pet.DhyanPetCharacter
import com.dhyan.app.ui.pet.PetEmotion
import com.dhyan.app.ui.pet.toFacialParams

/** The sky stays dark in both themes, like the Windows app and the website. */
object Sky {
    val Top = Color(0xFF0A231D)
    val Bottom = Color(0xFF154536)
    val Glow = Color(0xFF2F7D55)
    val Text = Color(0xFFEEF7EF)
    val Muted = Color(0xFFC4DCCD)
    val Leaf = Color(0xFF7AD656)
}

private val STARS = listOf(.08f to .16f, .2f to .46f, .31f to .09f, .68f to .12f, .79f to .38f, .9f to .2f, .93f to .6f, .13f to .7f)

/** Pip's night sky. Draws the session countdown as a ring around Pip when [progress] is given. */
@Composable
fun PipSky(
    emotion: PetEmotion,
    modifier: Modifier = Modifier,
    progress: Float? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    Column(
        modifier.fillMaxWidth().clip(RoundedCornerShape(28.dp))
            .background(Brush.verticalGradient(listOf(Sky.Top, Sky.Bottom))),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(Modifier.fillMaxWidth().height(if (progress == null) 150.dp else 220.dp), contentAlignment = Alignment.Center) {
            Canvas(Modifier.matchParentSize()) {
                STARS.forEachIndexed { i, (x, y) ->
                    drawCircle(Color.White.copy(alpha = if (i % 2 == 0) .65f else .35f), (if (i % 3 == 0) 1.6f else 1f) * density,
                        Offset(size.width * x, size.height * y))
                }
                if (progress != null) {
                    val stroke = 7.dp.toPx()
                    val diameter = 196.dp.toPx()
                    val corner = Offset(center.x - diameter / 2, center.y - diameter / 2)
                    drawCircle(Color.White.copy(alpha = .12f), diameter / 2, style = Stroke(stroke))
                    drawArc(Sky.Leaf, -90f, 360f * progress.coerceIn(0f, 1f), false, corner,
                        Size(diameter, diameter), style = Stroke(stroke, cap = StrokeCap.Round))
                }
            }
            DhyanPetCharacter(emotion, emotion.toFacialParams(false), false, Offset.Zero, Offset.Zero, 1f, 1f,
                null, Modifier.size(132.dp))
        }
        CompositionLocalProvider(
            LocalContentColor provides Sky.Text,
            LocalTextStyle provides TextStyle(textAlign = TextAlign.Center)
        ) {
            Column(
                Modifier.fillMaxWidth()
                    .background(Brush.verticalGradient(listOf(Color.Transparent, Sky.Glow.copy(alpha = .55f))))
                    .padding(start = 20.dp, end = 20.dp, bottom = 20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(6.dp),
                content = content
            )
        }
    }
}
