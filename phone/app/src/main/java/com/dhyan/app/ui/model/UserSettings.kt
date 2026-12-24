package com.dhyan.app.ui.model

import android.content.Context
import com.dhyan.app.collectors.A11yCollector
import com.dhyan.app.twin.decision.PolicyMode
import com.dhyan.app.twin.decision.PolicySettings

/** Keeps the user's choices across restarts. Without this every restart went back to Off. */
object UserSettings {
    private const val PREFS = "hunch_user_settings"
    private const val KEY_SHIELD = "focus_shield"
    private const val KEY_BRAKE = "doomscroll_brake"
    private const val KEY_BEDTIME = "bedtime_guardian"

    internal fun encode(s: PolicySettings): Map<String, String> = mapOf(
        "mode" to s.mode.name,
        "kill_switch" to s.killSwitch.toString(),
        "kappa" to s.kappaDPerHour.toString(),
        "exploration" to s.explorationEnabled.toString(),
        "digest_interval" to s.digestIntervalMin.toString(),
        "allow_list" to s.allowListPackages.sorted().joinToString("\n"),
    )

    /** Unknown or damaged values fall back to the default for that field. */
    internal fun decode(values: Map<String, String?>): PolicySettings {
        val base = PolicySettings()
        return PolicySettings(
            mode = PolicyMode.entries.firstOrNull { it.name == values["mode"] } ?: base.mode,
            killSwitch = values["kill_switch"]?.toBooleanStrictOrNull() ?: base.killSwitch,
            kappaDPerHour = values["kappa"]?.toDoubleOrNull()?.takeIf { it.isFinite() && it > 0.0 } ?: base.kappaDPerHour,
            explorationEnabled = values["exploration"]?.toBooleanStrictOrNull() ?: base.explorationEnabled,
            epsilon = base.epsilon,
            strictSession = base.strictSession,
            allowListPackages = values["allow_list"]?.split("\n")?.filter { it.isNotBlank() }?.toSet() ?: base.allowListPackages,
            seed = base.seed,
            digestIntervalMin = values["digest_interval"]?.toIntOrNull()?.takeIf { it > 0 } ?: base.digestIntervalMin,
        )
    }

    fun restore(context: Context) {
        val prefs = prefs(context)
        PolicySettingsHolder.set(decode(encode(PolicySettings()).keys.associateWith { prefs.getString(it, null) }))
        A11yCollector.focusShieldEnabled = prefs.getBoolean(KEY_SHIELD, true)
        A11yCollector.doomscrollBrakeEnabled = prefs.getBoolean(KEY_BRAKE, true)
        A11yCollector.bedtimeGuardianEnabled = prefs.getBoolean(KEY_BEDTIME, true)
    }

    fun save(context: Context, settings: PolicySettings) {
        prefs(context).edit().apply { encode(settings).forEach { (k, v) -> putString(k, v) } }.apply()
    }

    fun saveShield(context: Context) {
        prefs(context).edit()
            .putBoolean(KEY_SHIELD, A11yCollector.focusShieldEnabled)
            .putBoolean(KEY_BRAKE, A11yCollector.doomscrollBrakeEnabled)
            .putBoolean(KEY_BEDTIME, A11yCollector.bedtimeGuardianEnabled)
            .apply()
    }

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}
