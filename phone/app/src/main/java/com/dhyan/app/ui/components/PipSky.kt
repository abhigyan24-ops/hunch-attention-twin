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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.dhyan.app.ui.pet.PetEmotion
import com.dhyan.app.ui.pet.drawMatrix
import com.dhyan.app.ui.pet.isAlert
import com.dhyan.app.ui.pet.matrixFrame
import com.dhyan.app.ui.pet.rememberMatrixTime
import com.dhyan.app.ui.theme.LocalLamp

/** The display stays dark in both themes, like the Windows app and the hardware it imitates. */
object Sky {
    val Top = Color(0xFF242A32)
    val Bottom = Color(0xFF0D0F13)
    val Screen = Color(0xFF05070A)
    val Pin = Color(0xFF8A96A3)
    val Text = Color(0xFFE8EDF2)
    val Muted = Color(0xFF9AA5B1)
    val Accent = Color(0xFF93FBE6)
}

/** The dot matrix display. The bottom row fills with the session when [progress] is given. */
@Composable
fun PipSky(
    emotion: PetEmotion,
    modifier: Modifier = Modifier,
    progress: Float? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    Column(
        modifier.fillMaxWidth().clip(RoundedCornerShape(6.dp))
            .background(Brush.verticalGradient(listOf(Sky.Top, Sky.Bottom))),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        val time = rememberMatrixTime(emotion)
        val lamp = LocalLamp.current
        // The screen sits in the panel like a chip: a row of pins above and below.
        Box(Modifier.padding(12.dp).fillMaxWidth().drawBehind {
            val pin = androidx.compose.ui.geometry.Size(5.dp.toPx(), 9.dp.toPx())
            val step = size.width / 14
            for (i in 1..13) for (y in listOf(-6.dp.toPx(), size.height - 3.dp.toPx()))
                drawRoundRect(Sky.Pin, androidx.compose.ui.geometry.Offset(i * step - pin.width / 2, y), pin,
                    androidx.compose.ui.geometry.CornerRadius(2.dp.toPx()))
        }.clip(RoundedCornerShape(10.dp)).background(Sky.Screen)
            .padding(horizontal = 8.dp, vertical = 10.dp)) {
            Canvas(Modifier.fillMaxWidth().aspectRatio(31f / 11f).semantics {
                contentDescription = "Pip, ${emotion.name.lowercase()}"
            }) {
                drawMatrix(matrixFrame(emotion, time, progress), androidx.compose.ui.geometry.Offset.Zero, size, emotion.isAlert(), lamp)
            }
        }
        CompositionLocalProvider(
            LocalContentColor provides Sky.Text,
            LocalTextStyle provides TextStyle(textAlign = TextAlign.Center)
        ) {
            Column(
                Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, bottom = 20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(6.dp),
                content = content
            )
        }
    }
}
