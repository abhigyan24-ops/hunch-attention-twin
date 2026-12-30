package com.dhyan.app.ui.components

import androidx.compose.material3.MaterialTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.dhyan.app.collectors.A11yCollector
import com.dhyan.app.pocketpark.PocketParkManager
import com.dhyan.app.update.UpdateCheckerManager
import kotlinx.coroutines.delay

/**
 * Pocket Park Card allowing users to quick-capture random distracting thoughts or lookup intentions
 * in 1 tap so they don't open a browser tab during focus.
 */
@Composable
fun PocketParkCard(modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val manager = remember(context) { PocketParkManager.getInstance(context) }
    var thoughts by remember { mutableStateOf(manager.getParkedThoughts()) }
    var inputText by remember { mutableStateOf("") }

    PastelSquircleCard(modifier = modifier, tone = PastelTone.SKY) {
        Text("Pocket Park", style = MaterialTheme.typography.titleMedium)

        Text(
            "Write a stray thought down here and come back to it after the session.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            OutlinedTextField(
                value = inputText,
                onValueChange = { inputText = it },
                placeholder = { Text("Look this up later…", style = MaterialTheme.typography.bodySmall) },
                modifier = Modifier.weight(1f),
                singleLine = true,
                shape = RoundedCornerShape(6.dp)
            )

            Button(
                onClick = {
                    if (inputText.isNotBlank()) {
                        manager.parkThought(inputText)
                        inputText = ""
                        thoughts = manager.getParkedThoughts()
                    }
                },
                shape = RoundedCornerShape(6.dp)
            ) {
                Text("Park")
            }
        }

        if (thoughts.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                thoughts.take(4).forEach { item ->
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(6.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = androidx.compose.foundation.BorderStroke(
                            1.dp,
                            MaterialTheme.colorScheme.outlineVariant
                        )
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = if (item.isCheckedOff) "✓ ${item.text}" else item.text,
                                style = MaterialTheme.typography.bodySmall,
                                color = if (item.isCheckedOff) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.weight(1f)
                            )

                            Row {
                                TextButton(
                                    onClick = {
                                        manager.checkOffThought(item.id)
                                        thoughts = manager.getParkedThoughts()
                                    },
                                    contentPadding = PaddingValues(horizontal = 6.dp)
                                ) {
                                    Text(if (item.isCheckedOff) "Undo" else "Done", style = MaterialTheme.typography.labelSmall)
                                }

                                TextButton(
                                    onClick = {
                                        manager.dismissThought(item.id)
                                        thoughts = manager.getParkedThoughts()
                                    },
                                    contentPadding = PaddingValues(horizontal = 6.dp)
                                ) {
                                    Text("Remove", style = MaterialTheme.typography.labelSmall)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/** Opens YouTube and Reddit for an hour, even during a focus session, for lectures and tutorials. */
@Composable
fun StudyPassCard(modifier: Modifier = Modifier) {
    val timer = A11yCollector.feedTimer
    var minutesLeft by remember { mutableIntStateOf(timer.studyPassMinutesLeft(System.currentTimeMillis())) }
    LaunchedEffect(Unit) {
        while (true) {
            minutesLeft = timer.studyPassMinutesLeft(System.currentTimeMillis())
            delay(5_000L)
        }
    }
    val active = minutesLeft > 0

    PastelSquircleCard(modifier = modifier) {
        Text("Study pass", style = MaterialTheme.typography.titleMedium)
        Text(
            if (active) "YouTube and Reddit are open for another $minutesLeft min."
            else "Watching a lecture or tutorial? This opens YouTube and Reddit for an hour, even during a session.",
            style = MaterialTheme.typography.bodyMedium
        )
        OutlinedButton(shape = MaterialTheme.shapes.small, onClick = {
            val now = System.currentTimeMillis()
            if (active) timer.disableStudyPass() else timer.enableStudyPass(now)
            minutesLeft = timer.studyPassMinutesLeft(now)
        }) { Text(if (active) "End study pass" else "Allow for 60 min") }
    }
}

/** Shows the installed version, and a newer release when GitHub has one. */
@Composable
fun HunchUpdateCard(modifier: Modifier = Modifier) {
    val context = LocalContext.current
    var info by remember { mutableStateOf(UpdateCheckerManager.getCachedUpdateInfo(context)) }
    LaunchedEffect(Unit) { info = UpdateCheckerManager.checkForUpdate(context, force = false) }
    val latest = info

    if (latest?.updateAvailable == true) {
        PastelSquircleCard(modifier = modifier, tone = PastelTone.SAND) {
            Text("Hunch ${latest.latestVersionTag} is out", style = MaterialTheme.typography.titleMedium)
            if (latest.releaseNotes.isNotBlank()) Text(latest.releaseNotes, style = MaterialTheme.typography.bodySmall)
            Button(shape = MaterialTheme.shapes.small, onClick = {
                context.startActivity(UpdateCheckerManager.createDownloadUpdateIntent(latest.apkDownloadUrl))
            }) { Text("Download") }
        }
    } else {
        val checked = !latest?.latestVersionTag.isNullOrBlank()
        Text(
            "Hunch ${UpdateCheckerManager.CURRENT_APP_VERSION}" + if (checked) ", up to date" else "",
            modifier = modifier.fillMaxWidth(),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
}
