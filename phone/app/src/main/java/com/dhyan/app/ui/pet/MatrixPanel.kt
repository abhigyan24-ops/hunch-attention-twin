package com.dhyan.app.ui.pet

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import kotlin.math.PI
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

const val MATRIX_COLS = 31
const val MATRIX_ROWS = 11

internal fun PetEmotion.isAlert() = this == PetEmotion.SURPRISED || this == PetEmotion.DIZZY

/** Which lamps are lit, 0 to 1 each. The Windows app draws the same patterns. */
fun matrixFrame(emotion: PetEmotion, time: Float, progress: Float?): FloatArray {
    val frame = FloatArray(MATRIX_COLS * MATRIX_ROWS)
    fun set(x: Int, y: Int, level: Float = 1f) {
        if (x in 0 until MATRIX_COLS && y in 0 until MATRIX_ROWS) {
            val i = y * MATRIX_COLS + x
            frame[i] = max(frame[i], level)
        }
    }
    if (progress != null) {
        val lit = (progress.coerceIn(0f, 1f) * MATRIX_COLS).roundToInt()
        for (x in 0 until MATRIX_COLS) set(x, MATRIX_ROWS - 1, if (x < lit) .85f else .1f)
    }
    when {
        emotion.isAlert() -> {
            val on = if (floor(time * 2f).toInt() % 2 == 0) 1f else .35f
            for (x in 14..16) {
                for (y in 1..5) set(x, y, on)
                set(x, 7, on); set(x, 8, on)
            }
            for (y in 2..7) { set(8, y, .7f); set(22, y, .7f) }
            for (y in listOf(2, 7)) { set(9, y, .7f); set(21, y, .7f) }
        }
        emotion == PetEmotion.HAPPY || emotion == PetEmotion.PROUD || emotion == PetEmotion.LOVE -> {
            listOf(10 to 4, 11 to 5, 12 to 6, 13 to 7, 14 to 6, 15 to 5, 16 to 4, 17 to 3, 18 to 2, 19 to 1)
                .forEach { (x, y) -> set(x, y); set(x + 1, y) }
        }
        else -> {
            val height = when (emotion) {
                PetEmotion.SLEEPY -> 1f
                PetEmotion.FOCUSED, PetEmotion.MEDITATING -> 2.4f
                else -> 3.8f
            }
            val speed = if (emotion == PetEmotion.SLEEPY || emotion == PetEmotion.MEDITATING) .9f else 2.6f
            var last = 4
            for (x in 0 until MATRIX_COLS) {
                val envelope = sin(x / (MATRIX_COLS - 1f) * PI.toFloat())
                val y = (4.5f + sin(x * .65f - time * speed) * sin(x * .21f + time * .7f) * height * envelope).roundToInt()
                for (k in min(last, y)..max(last, y)) set(x, k, if (k == y) 1f else .55f)
                last = y
            }
        }
    }
    return frame
}

/** Draws the lamps inside [area]. Unlit lamps stay faintly visible, as on a real panel. */
internal fun DrawScope.drawMatrix(frame: FloatArray, topLeft: Offset, area: Size, alert: Boolean, lamp: Color = Color(0xFF75F9DF)) {
    val pitch = min(area.width / MATRIX_COLS, area.height / MATRIX_ROWS)
    val origin = topLeft + Offset((area.width - pitch * MATRIX_COLS) / 2f, (area.height - pitch * MATRIX_ROWS) / 2f)
    val glow = if (alert) Color(0xFFFF9A3D) else lamp
    val core = if (alert) Color(0xFFFFE2BD) else Color(0xFFF3FEFC)
    frame.forEachIndexed { i, level ->
        val centre = origin + Offset((i % MATRIX_COLS + .5f) * pitch, (i / MATRIX_COLS + .5f) * pitch)
        drawCircle(Color(0xFF171C22), pitch * .36f, centre)
        if (level > 0f) {
            drawCircle(glow.copy(alpha = level * .25f), pitch * .8f, centre)
            drawCircle(glow.copy(alpha = level), pitch * .38f, centre)
            drawCircle(core.copy(alpha = level), pitch * .22f, centre)
        }
    }
}
