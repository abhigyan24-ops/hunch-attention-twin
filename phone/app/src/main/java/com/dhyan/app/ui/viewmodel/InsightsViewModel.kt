package com.dhyan.app.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.dhyan.app.data.DecisionDao
import com.dhyan.app.data.DecisionEntity
import com.dhyan.app.data.HeldNotifDao
import com.dhyan.app.twin.decision.Action
import com.dhyan.app.twin.decision.ActuationStatus
import com.dhyan.app.twin.params.InMemoryParamStore
import com.dhyan.app.twin.params.LogNormalStat
import com.dhyan.app.twin.params.ParamKeys
import java.time.Instant
import java.time.ZoneId
import kotlin.math.exp
import kotlin.math.roundToInt
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/** A value learned from this phone, with how many observations stand behind it. */
data class LearnedValue(val label: String, val value: String, val observations: Int)

/** Every number here is counted or learned on this phone. Anything without enough data is left out. */
data class InsightsUiState(
    val allowCount: Int = 0,
    val delayCount: Int = 0,
    val digestCount: Int = 0,
    val silentCount: Int = 0,
    val heldCount: Int = 0,
    val snoozedCount: Int = 0,
    val releasedCount: Int = 0,
    val failedOpenCount: Int = 0,
    val unknownCount: Int = 0,
    val totalDecisions: Int = 0,
    /** Alerts that were shown at once, whatever the model suggested. */
    val shownAtOnce: Int = 0,
    /** Alerts that arrived in each local hour, 0 to 23, over the last [WINDOW_DAYS] days. */
    val alertsByHour: List<Int> = List(24) { 0 },
    /** The model's own estimate for alerts it held. Null until one was held with a prediction. */
    val estimatedMinutesProtected: Double? = null,
    val learned: List<LearnedValue> = emptyList()
) {
    companion object { const val WINDOW_DAYS = 14 }
}

class InsightsViewModel(
    private val decisionDao: DecisionDao,
    private val heldNotifDao: HeldNotifDao,
    coroutineScope: CoroutineScope? = null,
    private val learned: () -> InMemoryParamStore? = { null },
    private val zone: ZoneId = ZoneId.systemDefault(),
    private val nowMs: () -> Long = System::currentTimeMillis
) : ViewModel() {

    private val scope = coroutineScope ?: viewModelScope
    private val _uiState = MutableStateFlow(InsightsUiState())
    val uiState: StateFlow<InsightsUiState> = _uiState.asStateFlow()

    init {
        refresh()
    }

    fun refresh() {
        scope.launch {
            val allows = decisionDao.countByAction(Action.ALLOW.name)
            val delays = decisionDao.countByAction(Action.DELAY.name)
            val digests = decisionDao.countByAction(Action.DIGEST.name)
            val silents = decisionDao.countByAction(Action.SILENT.name)
            val recent = decisionDao.since(nowMs() - InsightsUiState.WINDOW_DAYS * 86_400_000L)

            val total = allows + delays + digests + silents
            val everHeld = WAS_HELD.sumOf { decisionDao.countByStatus(it) }

            _uiState.value = InsightsUiState(
                allowCount = allows,
                delayCount = delays,
                digestCount = digests,
                silentCount = silents,
                heldCount = heldNotifDao.countByState(ActuationStatus.HELD.name),
                snoozedCount = heldNotifDao.countByState(ActuationStatus.SNOOZED.name),
                releasedCount = heldNotifDao.countByState(ActuationStatus.RELEASED.name),
                failedOpenCount = heldNotifDao.countByState(ActuationStatus.FAILED_OPEN.name),
                unknownCount = heldNotifDao.countByState(ActuationStatus.ACTUATION_UNKNOWN.name),
                totalDecisions = total,
                shownAtOnce = (total - everHeld).coerceAtLeast(0),
                alertsByHour = alertsByHour(recent, zone),
                estimatedMinutesProtected = estimatedMinutesProtected(recent),
                learned = learned()?.let(::learnedValues).orEmpty()
            )
        }
    }

    companion object {
        private const val MIN_PICKUPS = 10
        private const val MIN_DURATIONS = 5

        private val WAS_HELD = setOf(
            ActuationStatus.HELD.name, ActuationStatus.SNOOZED.name, ActuationStatus.RELEASED.name
        )

        private val APP_GROUPS = listOf(
            "social" to "Social apps", "video" to "Video",
            "communication" to "Messaging", "shopping" to "Shopping", "games" to "Games"
        )

        internal fun alertsByHour(decisions: List<DecisionEntity>, zone: ZoneId): List<Int> {
            val hours = IntArray(24)
            decisions.forEach { hours[Instant.ofEpochMilli(it.ts).atZone(zone).hour]++ }
            return hours.toList()
        }

        internal fun estimatedMinutesProtected(decisions: List<DecisionEntity>): Double? =
            decisions.filter { it.actuationStatus in WAS_HELD }
                .mapNotNull { it.deltaLMean?.takeIf { d -> d.isFinite() && d > 0.0 } }
                .takeIf { it.isNotEmpty() }?.sum()

        internal fun learnedValues(store: InMemoryParamStore): List<LearnedValue> = buildList {
            store.getBetaStat(ParamKeys.betaPickupGrandparent())?.takeIf { it.n >= MIN_PICKUPS }?.let {
                val share = it.successes / (it.successes + it.failures)
                add(LearnedValue("You pick up the phone after an alert", "${(share * 100).roundToInt()}%", it.n.roundToInt()))
            }
            APP_GROUPS.forEach { (category, label) ->
                minutes(store.getLogNormalStat(ParamKeys.lognormDwellParent(category)))?.let { (text, n) ->
                    add(LearnedValue("$label, typical visit", text, n))
                }
            }
            minutes(store.getLogNormalStat(ParamKeys.lognormResumeParent()))?.let { (text, n) ->
                add(LearnedValue("Time to get back to work", text, n))
            }
        }

        /** The store keeps logarithms, so exp(mean) is the median visit. */
        private fun minutes(stat: LogNormalStat?): Pair<String, Int>? {
            if (stat == null || stat.count < MIN_DURATIONS) return null
            return String.format(java.util.Locale.US, "%.1f min", exp(stat.welfordMean)) to stat.count.roundToInt()
        }
    }
}
