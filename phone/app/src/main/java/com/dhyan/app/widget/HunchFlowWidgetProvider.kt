package com.dhyan.app.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import com.dhyan.app.R
import com.dhyan.app.qs.CompanionPreferences
import com.dhyan.app.MainActivity

data class WidgetDisplayModel(val flow: String, val shield: String, val button: String)

class HunchFlowWidgetProvider : AppWidgetProvider() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            TOGGLE -> CompanionPreferences.toggle(context)
            else -> super.onReceive(context, intent)
        }
    }

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        if (ids.isEmpty()) return
        val state = CompanionPreferences.state(context)
        val model = formatWidgetState(state.remainingMinutes, state.focusMinutesToday, state.heldCount)
        val views = RemoteViews(context.packageName, R.layout.widget_hunch_flow).apply {
            setTextViewText(R.id.hunch_widget_flow, model.flow)
            setTextViewText(R.id.hunch_widget_shield, model.shield)
            setTextViewText(R.id.hunch_widget_toggle, model.button)
            setOnClickPendingIntent(R.id.hunch_widget_toggle, PendingIntent.getBroadcast(
                context, 0, Intent(context, HunchFlowWidgetProvider::class.java).setAction(TOGGLE),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            ))
            setOnClickPendingIntent(R.id.hunch_widget_park, PendingIntent.getActivity(
                context, 0, Intent(context, MainActivity::class.java),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            ))
        }
        manager.updateAppWidget(ids, views)
    }

    companion object {
        private const val TOGGLE = "com.hunch.action.TOGGLE_WIDGET_SHIELD"

        fun refresh(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val component = ComponentName(context, HunchFlowWidgetProvider::class.java)
            val ids = manager.getAppWidgetIds(component)
            if (ids.isNotEmpty()) context.sendBroadcast(Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
                .setComponent(component).putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids))
        }

        fun formatWidgetState(remainingMins: Int, focusMinsToday: Int, heldCount: Int): WidgetDisplayModel {
            val active = remainingMins > 0
            val status = if (active) "${remainingMins}m left" else "No session running"
            return WidgetDisplayModel(
                flow = "${focusMinsToday.coerceAtLeast(0)}m focused today",
                shield = if (heldCount > 0) "$status \u2022 $heldCount held" else status,
                button = if (active) "End session" else "Start 25 min",
            )
        }
    }
}
