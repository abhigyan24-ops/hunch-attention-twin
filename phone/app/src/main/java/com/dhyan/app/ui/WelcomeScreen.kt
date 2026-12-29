package com.dhyan.app.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.dhyan.app.ui.components.PipSky
import com.dhyan.app.ui.components.Sky
import com.dhyan.app.ui.pet.PetEmotion

/** First run only. Says what Hunch does before Android is asked for anything. */
@Composable
fun WelcomeScreen(onDone: () -> Unit) {
    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            Modifier.safeDrawingPadding().verticalScroll(rememberScrollState()).padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(20.dp)
        ) {
            PipSky(PetEmotion.HAPPY) {
                Text("Hunch", style = MaterialTheme.typography.headlineLarge)
                Text("Guards your focus.", style = MaterialTheme.typography.bodyLarge, color = Sky.Muted)
            }
            Point("Start a session", "Alerts wait until you finish. Calls, codes and trusted senders still come through.")
            Point("Nothing leaves without you", "Hunch never reads the text of a notification or what you type.")
            Point("Access is your choice", "Each permission is optional, and Hunch explains it before Android asks.")
            Button(shape = MaterialTheme.shapes.small, onClick = onDone, modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp)) { Text("Start using Hunch") }
        }
    }
}

@Composable
private fun Point(title: String, body: String) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(title, style = MaterialTheme.typography.titleMedium)
        Text(body, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}
