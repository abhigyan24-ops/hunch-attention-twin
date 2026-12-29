package com.dhyan.app.ui.theme

import androidx.compose.ui.graphics.Color
import androidx.compose.runtime.Composable
import androidx.compose.material3.MaterialTheme

/** Opaque design tokens: usable by the theme and host-side contrast tests. */
data class DhyanPalette(
    val background: Color, val surface: Color, val low: Color, val high: Color, val variant: Color,
    val text: Color, val muted: Color, val primary: Color, val onPrimary: Color,
    val primaryContainer: Color, val onPrimaryContainer: Color,
    val secondary: Color, val onSecondary: Color, val secondaryContainer: Color, val onSecondaryContainer: Color,
    val tertiary: Color, val onTertiary: Color, val tertiaryContainer: Color, val onTertiaryContainer: Color,
    val error: Color, val onError: Color, val errorContainer: Color, val onErrorContainer: Color,
    val outline: Color, val outlineVariant: Color
)

val LightPalette = DhyanPalette(
    background = Color(0xFFF1F3F5), surface = Color.White, low = Color(0xFFE9ECF0),
    high = Color(0xFFE2E6EB), variant = Color(0xFFDFE4E9), text = Color(0xFF10151B),
    muted = Color(0xFF4A5561), primary = Color(0xFF0A5A84), onPrimary = Color.White,
    primaryContainer = Color(0xFFE0F1FB), onPrimaryContainer = Color(0xFF0A527A),
    secondary = Color(0xFF7A4A12), onSecondary = Color.White,
    secondaryContainer = Color(0xFFF8ECDC), onSecondaryContainer = Color(0xFF6B3A0B),
    tertiary = Color(0xFF453FA8), onTertiary = Color.White,
    tertiaryContainer = Color(0xFFE9E9F8), onTertiaryContainer = Color(0xFF2F2C7A),
    error = Color(0xFFB3261E), onError = Color.White,
    errorContainer = Color(0xFFFBE9E7), onErrorContainer = Color(0xFF410002),
    outline = Color(0xFF6B7683), outlineVariant = Color(0xFFD8DDE3)
)
val DarkPalette = DhyanPalette(
    background = Color(0xFF0B0D10), surface = Color(0xFF13161B), low = Color(0xFF181C22),
    high = Color(0xFF20252D), variant = Color(0xFF282E37), text = Color(0xFFE8EDF2),
    muted = Color(0xFFA9B4BF), primary = Color(0xFF8FDCFF), onPrimary = Color(0xFF05202E),
    primaryContainer = Color(0xFF10293A), onPrimaryContainer = Color(0xFFA9E4FF),
    secondary = Color(0xFFFFC27A), onSecondary = Color(0xFF33230D),
    secondaryContainer = Color(0xFF2E2316), onSecondaryContainer = Color(0xFFFFD09A),
    tertiary = Color(0xFFBFC1FF), onTertiary = Color(0xFF28295F),
    tertiaryContainer = Color(0xFF1F2034), onTertiaryContainer = Color(0xFFCBCDFA),
    error = Color(0xFFFFB4AB), onError = Color(0xFF690005),
    errorContainer = Color(0xFF43201D), onErrorContainer = Color(0xFFFFDAD6),
    outline = Color(0xFF8693A0), outlineVariant = Color(0xFF282E37)
)


val VoidBlack @Composable get() = MaterialTheme.colorScheme.background
val SurfaceBase @Composable get() = MaterialTheme.colorScheme.surface
val SurfaceElevated @Composable get() = MaterialTheme.colorScheme.surfaceContainerHigh
val SurfaceCard @Composable get() = MaterialTheme.colorScheme.surfaceContainerLow
val SurfaceCardHover @Composable get() = MaterialTheme.colorScheme.surfaceContainerHigh
val BorderSubtle @Composable get() = MaterialTheme.colorScheme.outlineVariant
val BorderHighlight @Composable get() = MaterialTheme.colorScheme.primary
val TextPrimary @Composable get() = MaterialTheme.colorScheme.onSurface
val TextSecondary @Composable get() = MaterialTheme.colorScheme.onSurfaceVariant
val TextMuted @Composable get() = MaterialTheme.colorScheme.onSurfaceVariant
val TextInverse @Composable get() = MaterialTheme.colorScheme.onPrimary
val DhyanPrimary @Composable get() = MaterialTheme.colorScheme.primary
val DhyanPrimaryGlow @Composable get() = MaterialTheme.colorScheme.primary
val DhyanSecondary @Composable get() = MaterialTheme.colorScheme.secondary
val DhyanTeal @Composable get() = MaterialTheme.colorScheme.primary
val StateDeepFocus @Composable get() = MaterialTheme.colorScheme.primary
val StateDeepFocusGlow @Composable get() = MaterialTheme.colorScheme.primary
val StateDeepFocusBg @Composable get() = MaterialTheme.colorScheme.primaryContainer
val StateWorking @Composable get() = MaterialTheme.colorScheme.tertiary
val StateWorkingGlow @Composable get() = MaterialTheme.colorScheme.tertiary
val StateWorkingBg @Composable get() = MaterialTheme.colorScheme.tertiaryContainer
val StateDrifting @Composable get() = MaterialTheme.colorScheme.secondary
val StateDriftingGlow @Composable get() = MaterialTheme.colorScheme.secondary
val StateDriftingBg @Composable get() = MaterialTheme.colorScheme.secondaryContainer
val StateDistracted @Composable get() = MaterialTheme.colorScheme.error
val StateDistractedGlow @Composable get() = MaterialTheme.colorScheme.error
val StateDistractedBg @Composable get() = MaterialTheme.colorScheme.errorContainer
val StateRecovering @Composable get() = MaterialTheme.colorScheme.tertiary
val StateRecoveringGlow @Composable get() = MaterialTheme.colorScheme.tertiary
val StateRecoveringBg @Composable get() = MaterialTheme.colorScheme.tertiaryContainer
val StateFatigued @Composable get() = MaterialTheme.colorScheme.onSurfaceVariant
val StateFatiguedBg @Composable get() = MaterialTheme.colorScheme.surfaceVariant
val VerdictAllow @Composable get() = MaterialTheme.colorScheme.primary
val VerdictDigest @Composable get() = MaterialTheme.colorScheme.tertiary
val VerdictDelay @Composable get() = MaterialTheme.colorScheme.secondary
val VerdictSilent @Composable get() = MaterialTheme.colorScheme.onSurfaceVariant
