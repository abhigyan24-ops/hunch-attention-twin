package com.dhyan.app.ui.theme

import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import com.dhyan.app.ui.model.HunchMode

private fun scheme(p: DhyanPalette, dark: Boolean): ColorScheme {
    val base = if (dark) darkColorScheme() else lightColorScheme()
    return base.copy(
        primary = p.primary, onPrimary = p.onPrimary,
        primaryContainer = p.primaryContainer, onPrimaryContainer = p.onPrimaryContainer,
        secondary = p.secondary, onSecondary = p.onSecondary,
        secondaryContainer = p.secondaryContainer, onSecondaryContainer = p.onSecondaryContainer,
        tertiary = p.tertiary, onTertiary = p.onTertiary,
        tertiaryContainer = p.tertiaryContainer, onTertiaryContainer = p.onTertiaryContainer,
        error = p.error, onError = p.onError,
        errorContainer = p.errorContainer, onErrorContainer = p.onErrorContainer,
        background = p.background, onBackground = p.text,
        surface = p.surface, onSurface = p.text,
        surfaceVariant = p.variant, onSurfaceVariant = p.muted,
        surfaceDim = p.background, surfaceBright = p.high,
        surfaceContainerLowest = p.background, surfaceContainerLow = p.low,
        surfaceContainer = p.low, surfaceContainerHigh = p.high, surfaceContainerHighest = p.variant,
        outline = p.outline, outlineVariant = p.outlineVariant, surfaceTint = p.primary
    )
}

/** The lamp colour of the display, which follows the mode. */
val LocalLamp = staticCompositionLocalOf { Color(0xFF75F9DF) }

private fun ColorScheme.forMode(mode: HunchMode, dark: Boolean): ColorScheme {
    if (mode == HunchMode.STANDARD || mode == HunchMode.AUTO) return this
    val accent = if (dark) mode.accent else mode.lightAccent
    val container = lerp(surface, accent, if (dark) .18f else .12f)
    return copy(
        primary = accent, onPrimary = if (dark) Color(0xFF0B0D10) else Color.White,
        primaryContainer = container, onPrimaryContainer = if (dark) accent else mode.lightAccent,
        surfaceTint = accent
    )
}

@Composable
fun DhyanTheme(darkTheme: Boolean = true, mode: HunchMode = HunchMode.STANDARD, content: @Composable () -> Unit) {
    val lamp = if (mode == HunchMode.STANDARD || mode == HunchMode.AUTO) Color(0xFF75F9DF) else mode.accent
    CompositionLocalProvider(LocalLamp provides lamp) {
        MaterialTheme(
            colorScheme = scheme(if (darkTheme) DarkPalette else LightPalette, darkTheme).forMode(mode, darkTheme),
            typography = DhyanTypography,
            shapes = DhyanShapes,
            content = content
        )
    }
}
