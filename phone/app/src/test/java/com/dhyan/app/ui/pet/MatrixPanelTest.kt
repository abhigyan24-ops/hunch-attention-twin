package com.dhyan.app.ui.pet

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class MatrixPanelTest {
    @Test fun everyMoodDrawsInsideThePanel() {
        PetEmotion.entries.forEach { emotion ->
            val frame = matrixFrame(emotion, 12.3f, .4f)
            assertEquals(MATRIX_COLS * MATRIX_ROWS, frame.size)
            assertTrue(frame.all { it in 0f..1f })
            assertTrue(frame.any { it > .3f })
        }
    }

    @Test fun theBottomRowFollowsTheSession() {
        fun lit(progress: Float) = matrixFrame(PetEmotion.FOCUSED, 0f, progress)
            .takeLast(MATRIX_COLS).count { it > .5f }
        assertEquals(0, lit(0f))
        assertEquals(MATRIX_COLS, lit(1f))
    }
}
