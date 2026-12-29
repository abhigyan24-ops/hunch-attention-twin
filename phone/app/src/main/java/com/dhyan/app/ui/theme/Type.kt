package com.dhyan.app.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

private fun type(size: Int, line: Int, weight: FontWeight = FontWeight.Normal) =
    TextStyle(fontFamily = FontFamily.SansSerif, fontSize = size.sp, lineHeight = line.sp, fontWeight = weight)

val DhyanTypography = Typography(
    displayLarge = type(64, 72, FontWeight.Medium).copy(fontFamily = FontFamily.Monospace),
    headlineLarge = type(36, 43, FontWeight.SemiBold).copy(fontFamily = FontFamily.Monospace),
    headlineMedium = type(24, 32, FontWeight.SemiBold).copy(fontFamily = FontFamily.Monospace),
    headlineSmall = type(22, 30, FontWeight.Medium),
    titleLarge = type(20, 28, FontWeight.SemiBold),
    titleMedium = type(16, 24, FontWeight.Medium),
    titleSmall = type(14, 20, FontWeight.Medium),
    bodyLarge = type(16, 26),
    bodyMedium = type(14, 22),
    bodySmall = type(12, 18),
    labelLarge = type(14, 20, FontWeight.Medium),
    labelMedium = type(12, 18, FontWeight.Medium),
    labelSmall = type(12, 18, FontWeight.Medium)
)
