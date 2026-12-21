package ua.mil.platoon687.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val TacticalBg = Color(0xFF111412)
val TacticalSurface = Color(0xFF1A1F1C)
val TacticalSurfaceVariant = Color(0xFF222824)
val TacticalOutline = Color(0xFF2B332E)
val TacticalTextPrimary = Color(0xFFE8ECE9)
val TacticalTextSecondary = Color(0xFF9EA9A2)
val TacticalAmber = Color(0xFFD98A2B)
val TacticalGreen = Color(0xFF7EC196)
val TacticalRed = Color(0xFFE0665B)
val TacticalBlue = Color(0xFF6DA8D6)

private val DarkTacticalScheme = darkColorScheme(
    primary = TacticalAmber,
    onPrimary = Color(0xFF14110C),
    secondary = TacticalGreen,
    onSecondary = Color(0xFF0E1A12),
    tertiary = TacticalBlue,
    background = TacticalBg,
    onBackground = TacticalTextPrimary,
    surface = TacticalSurface,
    onSurface = TacticalTextPrimary,
    surfaceVariant = TacticalSurfaceVariant,
    onSurfaceVariant = TacticalTextSecondary,
    outline = TacticalOutline,
    error = TacticalRed,
    onError = Color(0xFF1E0B09),
)

private val LightTacticalScheme = lightColorScheme(
    primary = Color(0xFFB36B16),
    onPrimary = Color.White,
    secondary = Color(0xFF2D7A4B),
    onSecondary = Color.White,
    background = Color(0xFFF3F4F2),
    onBackground = Color(0xFF141815),
    surface = Color.White,
    onSurface = Color(0xFF141815),
    surfaceVariant = Color(0xFFE7EAE6),
    onSurfaceVariant = Color(0xFF4F5952),
    outline = Color(0xFFCBD2CD),
    error = Color(0xFFB93A2F),
    onError = Color.White,
)

@Composable
fun PlatoonTheme(
    darkTheme: Boolean = true,
    content: @Composable () -> Unit,
) {
    val scheme = if (darkTheme) DarkTacticalScheme else LightTacticalScheme
    MaterialTheme(
        colorScheme = scheme,
        content = content,
    )
}
