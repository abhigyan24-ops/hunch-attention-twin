package com.dhyan.app.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.dhyan.app.actuator.InMemoryParamPersistence
import com.dhyan.app.data.AppLabelDao
import com.dhyan.app.ingest.AppCategorizer
import com.dhyan.app.personas.GeneratorConfig
import com.dhyan.app.personas.LoggingPolicy
import com.dhyan.app.personas.PersonaCatalog
import com.dhyan.app.personas.World
import com.dhyan.app.personas.world.HistoryGenerator
import com.dhyan.app.twin.SimOutcome
import com.dhyan.app.twin.TwinEngine
import com.dhyan.app.twin.context.ContextBucketer
import com.dhyan.app.twin.context.FatigueIndex
import com.dhyan.app.twin.context.HourBand
import com.dhyan.app.twin.decision.Action
import com.dhyan.app.twin.decision.DecisionPipeline
import com.dhyan.app.twin.decision.ImportanceModel
import com.dhyan.app.twin.decision.ModelImportanceProvider
import com.dhyan.app.twin.decision.NotificationFacts
import com.dhyan.app.twin.decision.PolicyMode
import com.dhyan.app.twin.decision.PolicySettings
import com.dhyan.app.twin.decision.TwinEngineLossPredictor
import com.dhyan.app.twin.episodes.EpisodeBuilder
import com.dhyan.app.twin.episodes.EpisodeCloser
import com.dhyan.app.twin.episodes.EventStreamAdapter
import com.dhyan.app.twin.model.ContextSnapshot
import com.dhyan.app.twin.model.FocusState
import com.dhyan.app.twin.model.LaptopState
import com.dhyan.app.twin.model.NotificationInput
import com.dhyan.app.twin.model.PhoneState
import com.dhyan.app.twin.model.TaskSource
import com.dhyan.app.twin.model.TaskType
import com.dhyan.app.twin.model.TwinConfig
import com.dhyan.app.twin.params.InMemoryParamStore
import com.dhyan.app.ui.model.ActionVerdict
import com.dhyan.app.ui.model.AttentionState
import com.dhyan.app.ui.model.LaptopPresence
import com.dhyan.app.ui.model.PersonaCatalog as UiPersonaCatalog
import com.dhyan.app.ui.model.PersonaProfile
import com.dhyan.app.ui.model.SimulationResult
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import java.util.concurrent.ConcurrentHashMap

data class SimAppOption(
    val label: String,
    val packageName: String,
    val category: String,
    val notifCat: String
)

data class SimulateUiState(
    val selectedPersona: PersonaProfile = UiPersonaCatalog.REAL_USER,
    val isTrained: Boolean = false,
    val isReplaying: Boolean = false,
    val replayProgress: Float = 0f,
    val taskType: String = "coding",
    val attentionState: AttentionState = AttentionState.DEEP_FOCUS,
    val laptopPresence: LaptopPresence = LaptopPresence.FLOWING,
    val hoursWorked: Double = 4.0,
    val minutesInState: Int = 45,
    val currentHour: Int = 14,
    val fatigueBand: String = "med",
    val fatigueIndex: Double = 0.33,
    val hourBand: String = "afternoon",
    val simApp: String = "Instagram",
    val simCategory: String = "social",
    val simNotifCat: String = "social_notif",
    val simSender: String = "@contact",
    val simUrgency: Double = 0.2,
    val simRepeatCount: Int = 0,
    val simIsVip: Boolean = false,
    val simulationResult: SimulationResult,
    val deltaLMean: Double = 0.0,
    val evidenceStrength: Double = 0.0,
    val nEff: Double = 0.0,
    val modelVersion: Long = 0L,
    val provenance: String = "",
    val isTwinLabExpanded: Boolean = false,
    val isFailOpen: Boolean = false,
    val reasonCode: String = "cost_selected",
    val priorAlpha: Double = 3.0,
    val priorBeta: Double = 4.0,
    val availableApps: List<SimAppOption> = emptyList()
)

class SimulateViewModel(
    private val appLabelDao: AppLabelDao? = null,
    /** What Hunch has learned from the owner of this phone. */
    private val ownStore: () -> InMemoryParamStore? = { null }
) : ViewModel() {

    companion object {
        val DEFAULT_REAL_APPS = listOf(
            SimAppOption("Instagram", "com.instagram.android", "social", "social_notif"),
            SimAppOption("WhatsApp", "com.whatsapp", "communication", "msg"),
            SimAppOption("Slack", "com.slack", "communication", "msg"),
            SimAppOption("Gmail", "com.google.android.gm", "communication", "msg"),
            SimAppOption("Amazon", "com.amazon.mShop.android.shopping", "shopping", "promo"),
            SimAppOption("Docs", "com.google.android.apps.docs", "docs", "alert"),
            SimAppOption("YouTube", "com.google.android.youtube", "video", "social_notif"),
            SimAppOption("Chrome", "com.android.chrome", "utility", "alert")
        )

        /** In-memory cache for Stage 4 replay-trained parameter stores. Never writes to Room. */
        val personaStoreCache = ConcurrentHashMap<String, InMemoryParamStore>()

        /** Isolated cold parameter store with zero disk persistence. */
        val coldStore = InMemoryParamStore(persistence = InMemoryParamPersistence(), flushDispatcher = Dispatchers.Unconfined).apply {
            runBlocking { load() }
        }

        suspend fun trainPersona(personaName: String, onProgress: (Float) -> Unit = {}): InMemoryParamStore {
            personaStoreCache[personaName]?.let { return it }
            val personaDef = try {
                PersonaCatalog.byName(personaName)
            } catch (_: Exception) {
                PersonaCatalog.byName("Rahul")
            }
            val config = GeneratorConfig(seed = 42L, days = 14, world = World.MATCHED, loggingPolicy = LoggingPolicy.ShowAll)
            val generated = HistoryGenerator.generate(personaDef, config)
            val store = InMemoryParamStore(persistence = InMemoryParamPersistence(), flushDispatcher = Dispatchers.Unconfined)
            store.load()
            val closer = EpisodeCloser(store)
            val builder = EpisodeBuilder(windowMin = 30.0, onEpisodeClosed = { ep -> closer.onEpisodeClosed(ep) })
            val tz = java.util.TimeZone.getTimeZone(personaDef.defaults.timezone)
            val adapter = EventStreamAdapter(builder, tz)
            val total = generated.events.size
            for (i in 0 until total) {
                val ev = generated.events[i]
                adapter.processEvent(ev.type, ev.ts, ev.payload.values)
                if (i % 500 == 0 && total > 0) {
                    onProgress(i.toFloat() / total)
                }
            }
            if (generated.events.isNotEmpty()) {
                builder.checkTimeout(generated.events.last().ts + 35 * 60 * 1000L)
            }
            onProgress(1.0f)
            personaStoreCache[personaName] = store
            return store
        }
    }

    private val _uiState = MutableStateFlow(computeInitialState())
    val uiState: StateFlow<SimulateUiState> = _uiState.asStateFlow()

    init {
        refreshApps()
    }

    /** The owner's model keeps learning, so use its latest state whenever the screen opens. */
    fun refresh() {
        if (!_uiState.value.isReplaying) recompute()
    }

    fun refreshApps() {
        viewModelScope.launch(Dispatchers.IO) {
            val loaded = appLabelDao?.loadAll()?.map { entity ->
                val notifCat = when (entity.category) {
                    "communication" -> "msg"
                    "shopping" -> "promo"
                    "docs", "utility", "system" -> "alert"
                    else -> "social_notif"
                }
                SimAppOption(
                    label = entity.label,
                    packageName = entity.pkg,
                    category = AppCategorizer.categorize(entity.pkg)
                        .takeIf { it != AppCategorizer.Cat.UNKNOWN } ?: entity.category,
                    notifCat = notifCat
                )
            } ?: emptyList()

            val combined = (loaded + DEFAULT_REAL_APPS).distinctBy { it.packageName }
            _uiState.value = _uiState.value.copy(availableApps = combined)
        }
    }

    fun selectApp(option: SimAppOption) {
        _uiState.value = _uiState.value.copy(
            simApp = option.label,
            simCategory = option.category,
            simNotifCat = option.notifCat
        )
        recompute()
    }

    private fun computeInitialState(): SimulateUiState {
        val fIndex = FatigueIndex.compute(hoursWorked = 4.0, switchRateZ = 0.0, stallRatio = 0.0)
        val fBand = FatigueIndex.band(fIndex)
        val hBand = HourBand.from(14).wire

        val initialOutcome = runTwinSimulation(
            store = ownStore()?.takeIf { it.isLoaded } ?: coldStore,
            personaName = "You",
            isTrained = false,
            task = "coding",
            category = "social",
            notifCat = "social_notif",
            isVip = false,
            urgency = 0.2,
            repeatCount = 0,
            hoursWorked = 4.0,
            minutesInState = 45,
            hourBand = hBand,
            fatigueBand = fBand,
            attentionState = AttentionState.DEEP_FOCUS
        )

        return SimulateUiState(
            selectedPersona = UiPersonaCatalog.REAL_USER,
            simulationResult = initialOutcome.simResult,
            deltaLMean = initialOutcome.simResult.expectedLostShowMin - initialOutcome.simResult.expectedLostSuppressMin,
            evidenceStrength = initialOutcome.evidenceStrength,
            nEff = initialOutcome.nEff,
            modelVersion = initialOutcome.modelVersion,
            provenance = initialOutcome.provenance,
            isFailOpen = initialOutcome.isFailOpen,
            reasonCode = initialOutcome.reasonCode,
            priorAlpha = initialOutcome.priorAlpha,
            priorBeta = initialOutcome.priorBeta,
            fatigueIndex = fIndex,
            fatigueBand = fBand,
            hourBand = hBand,
            availableApps = DEFAULT_REAL_APPS
        )
    }

    fun selectPersona(persona: PersonaProfile) {
        _uiState.value = _uiState.value.copy(selectedPersona = persona)
        if (_uiState.value.isTrained && persona.id != UiPersonaCatalog.REAL_USER.id) {
            loadTrainedPersonaAndRecompute(persona.name.split(" ")[0])
        } else {
            recompute()
        }
    }

    fun setTrained(trained: Boolean) {
        _uiState.value = _uiState.value.copy(isTrained = trained)
        if (trained && _uiState.value.selectedPersona.id != UiPersonaCatalog.REAL_USER.id) {
            val name = _uiState.value.selectedPersona.name.split(" ")[0]
            loadTrainedPersonaAndRecompute(name)
        } else {
            recompute()
        }
    }

    private fun loadTrainedPersonaAndRecompute(personaName: String) {
        val cached = personaStoreCache[personaName]
        if (cached != null) {
            recompute(storeOverride = cached)
            return
        }
        _uiState.value = _uiState.value.copy(isReplaying = true, replayProgress = 0f)
        viewModelScope.launch(Dispatchers.Default) {
            val store = trainPersona(personaName) { progress ->
                _uiState.value = _uiState.value.copy(replayProgress = progress)
            }
            _uiState.value = _uiState.value.copy(isReplaying = false, replayProgress = 1f)
            recompute(storeOverride = store)
        }
    }

    fun setTask(task: String) {
        _uiState.value = _uiState.value.copy(taskType = task)
        recompute()
    }

    fun setAttentionState(state: AttentionState) {
        _uiState.value = _uiState.value.copy(attentionState = state)
        recompute()
    }

    fun setCategory(category: String, notifCat: String) {
        _uiState.value = _uiState.value.copy(simCategory = category, simNotifCat = notifCat)
        recompute()
    }

    fun setIsVip(isVip: Boolean) {
        _uiState.value = _uiState.value.copy(simIsVip = isVip)
        recompute()
    }

    fun setHoursWorked(hours: Double) {
        val fIndex = FatigueIndex.compute(hoursWorked = hours, switchRateZ = 0.0, stallRatio = 0.0)
        val fBand = FatigueIndex.band(fIndex)
        _uiState.value = _uiState.value.copy(
            hoursWorked = hours,
            fatigueIndex = fIndex,
            fatigueBand = fBand
        )
        recompute()
    }

    fun setMinutesInState(minutes: Int) {
        _uiState.value = _uiState.value.copy(minutesInState = minutes)
        recompute()
    }

    fun setCurrentHour(hour: Int) {
        val hBand = HourBand.from(hour).wire
        _uiState.value = _uiState.value.copy(currentHour = hour, hourBand = hBand)
        recompute()
    }

    fun setUrgency(urgency: Double) {
        _uiState.value = _uiState.value.copy(simUrgency = urgency)
        recompute()
    }

    fun setRepeatCount(repeatCount: Int) {
        _uiState.value = _uiState.value.copy(simRepeatCount = repeatCount)
        recompute()
    }

    fun toggleTwinLab(expanded: Boolean) {
        _uiState.value = _uiState.value.copy(isTwinLabExpanded = expanded)
    }

    private fun recompute(storeOverride: InMemoryParamStore? = null) {
        val s = _uiState.value
        val name = s.selectedPersona.name.split(" ")[0]
        val isOwner = s.selectedPersona.id == UiPersonaCatalog.REAL_USER.id
        val activeStore = when {
            isOwner -> ownStore()?.takeIf { it.isLoaded } ?: coldStore
            storeOverride != null -> storeOverride
            s.isTrained -> personaStoreCache[name] ?: coldStore
            else -> coldStore
        }

        val outcome = runTwinSimulation(
            store = activeStore,
            personaName = name,
            isTrained = !isOwner && s.isTrained && activeStore != coldStore,
            task = s.taskType,
            category = s.simCategory,
            notifCat = s.simNotifCat,
            isVip = s.simIsVip,
            urgency = s.simUrgency,
            repeatCount = s.simRepeatCount,
            hoursWorked = s.hoursWorked,
            minutesInState = s.minutesInState,
            hourBand = s.hourBand,
            fatigueBand = s.fatigueBand,
            attentionState = s.attentionState
        )

        val deltaL = outcome.simResult.expectedLostShowMin - outcome.simResult.expectedLostSuppressMin
        _uiState.value = s.copy(
            simulationResult = outcome.simResult,
            deltaLMean = deltaL,
            evidenceStrength = outcome.evidenceStrength,
            nEff = outcome.nEff,
            modelVersion = outcome.modelVersion,
            provenance = outcome.provenance,
            isFailOpen = outcome.isFailOpen,
            reasonCode = outcome.reasonCode,
            priorAlpha = outcome.priorAlpha,
            priorBeta = outcome.priorBeta
        )
    }

    private data class TwinRunOutcome(
        val simResult: SimulationResult,
        val evidenceStrength: Double,
        val nEff: Double,
        val modelVersion: Long,
        val provenance: String,
        val isFailOpen: Boolean,
        val reasonCode: String,
        val priorAlpha: Double,
        val priorBeta: Double
    )

    private fun runTwinSimulation(
        store: InMemoryParamStore,
        personaName: String,
        isTrained: Boolean,
        task: String,
        category: String,
        notifCat: String,
        isVip: Boolean,
        urgency: Double,
        repeatCount: Int,
        hoursWorked: Double,
        minutesInState: Int,
        hourBand: String,
        fatigueBand: String,
        attentionState: AttentionState
    ): TwinRunOutcome {
        val nowMs = System.currentTimeMillis()

        val focusEnum = when (attentionState) {
            AttentionState.DEEP_FOCUS -> FocusState.DEEP_FOCUS
            AttentionState.WORKING -> FocusState.WORKING
            AttentionState.DRIFTING -> FocusState.DRIFTING
            AttentionState.DISTRACTED -> FocusState.DISTRACTED
            AttentionState.RECOVERING -> FocusState.RECOVERING
            AttentionState.FATIGUED -> FocusState.BREAK
        }

        val taskEnum = when (task.lowercase()) {
            "coding" -> TaskType.CODING
            "studying" -> TaskType.STUDYING
            "writing" -> TaskType.WRITING
            "gaming" -> TaskType.GAMING
            else -> TaskType.BROWSING
        }

        val snapshot = ContextSnapshot(
            ts = nowMs,
            focusState = focusEnum,
            taskType = taskEnum,
            taskSource = TaskSource.DECLARED,
            confidence = 0.85,
            hourBand = hourBand,
            minutesInState = minutesInState.toDouble(),
            fatigueBand = fatigueBand,
            recentInterrupts30m = 0,
            laptopState = LaptopState.FLOWING,
            phoneState = PhoneState.SCREEN_OFF,
            secondScreenOverlap = true,
            declaredSession = null
        )

        val notifInput = NotificationInput(
            appCat = category,
            notifCat = notifCat,
            isVip = isVip,
            urgencyScore = urgency,
            repeatCount5m = repeatCount
        )

        val engine = TwinEngine(store, TwinConfig.default(), clock = { nowMs })
        val simOutcome = engine.simulate(snapshot, notifInput, seed = 42L)

        val bucket = ContextBucketer.bucket(snapshot, notifInput)
        val baseline = ContextBucketer.baselineBucket(snapshot)
        val resolvedSnapshot = store.resolve(bucket, baseline, notifInput)
        val (priorAlpha, priorBeta) = com.dhyan.app.twin.params.PriorTable.pickupPrior(category, notifCat, fatigueBand)

        val facts = NotificationFacts(
            keyHash = "sim_${category}_${notifCat}",
            postedTsMs = nowMs,
            pkg = when (category) {
                "social" -> "com.instagram.android"
                "communication" -> "com.whatsapp"
                "shopping" -> "com.amazon.mShop.android.shopping"
                else -> "com.google.android.apps.docs"
            },
            appCat = category,
            notifCat = notifCat,
            senderHash = "sim_sender_hash",
            isVip = isVip,
            urgencyScore = urgency,
            hasReplyAction = category == "communication",
            isMessagingStyle = category == "communication",
            repeatCount5m = repeatCount,
            isOtpLike = false,
            hasEmergencyKeyword = false
        )

        val lossPredictor = TwinEngineLossPredictor(store)
        val importanceProvider = ModelImportanceProvider(ImportanceModel())
        val pipeline = DecisionPipeline(lossPredictor, importanceProvider)
        val decision = pipeline.decide(facts, snapshot, PolicySettings(mode = PolicyMode.LIVE, seed = 42L), nowMs)

        return when (simOutcome) {
            is SimOutcome.Ready -> {
                val r = simOutcome.result
                val verdict = when (decision.action) {
                    Action.ALLOW -> ActionVerdict.ALLOW
                    Action.DELAY -> ActionVerdict.DELAY
                    Action.DIGEST -> ActionVerdict.DIGEST
                    Action.SILENT -> ActionVerdict.SILENT
                }

                val nEffIsReal = r.nEff > 0.0
                val provenanceText = if (isTrained) {
                    "Trained on 14 simulated days of $personaName."
                } else {
                    if (nEffIsReal) "Using what Hunch has learned from you." else "Using starting assumptions. Nothing has been learned from you for this kind of alert yet."
                }

                val simResult = SimulationResult(
                    pDistractionShow = r.show.pLossGt1Min,
                    pDistractionSuppress = r.suppress.pLossGt1Min,
                    expectedLostShowMin = r.show.mean,
                    ciLowShowMin = r.deltaL80SimIntervalLow,
                    ciHighShowMin = r.deltaL80SimIntervalHigh,
                    expectedLostSuppressMin = r.suppress.mean,
                    verdict = verdict,
                    explanation = decision.explanation,
                    betaAlpha = resolvedSnapshot?.pickupAlpha ?: 1.0,
                    betaBeta = resolvedSnapshot?.pickupBeta ?: 1.0,
                    lognormMu = resolvedSnapshot?.dwellMeanLog?.get("${category}/other")
                        ?: resolvedSnapshot?.dwellMeanLog?.values?.firstOrNull() ?: 2.2,
                    lognormSigma = resolvedSnapshot?.dwellSigma?.get("${category}/other")
                        ?: resolvedSnapshot?.dwellSigma?.values?.firstOrNull() ?: 0.6
                )

                TwinRunOutcome(
                    simResult = simResult,
                    evidenceStrength = r.evidenceStrength,
                    nEff = r.nEff,
                    modelVersion = r.modelVersion,
                    provenance = provenanceText,
                    isFailOpen = decision.failedOpen,
                    reasonCode = decision.reasonCode,
                    priorAlpha = priorAlpha,
                    priorBeta = priorBeta
                )
            }
            is SimOutcome.NotReady -> {
                val simResult = SimulationResult(
                    pDistractionShow = 0.0,
                    pDistractionSuppress = 0.0,
                    expectedLostShowMin = 0.0,
                    ciLowShowMin = 0.0,
                    ciHighShowMin = 0.0,
                    expectedLostSuppressMin = 0.0,
                    verdict = ActionVerdict.ALLOW,
                    explanation = "ALLOW: Model not ready, allowed (fail open) [reason: ${simOutcome.reason.name}] — spec 25.5",
                    betaAlpha = 1.0,
                    betaBeta = 1.0,
                    lognormMu = 2.2,
                    lognormSigma = 0.6
                )

                TwinRunOutcome(
                    simResult = simResult,
                    evidenceStrength = 0.0,
                    nEff = 0.0,
                    modelVersion = 0L,
                    provenance = "The model is still loading.",
                    isFailOpen = true,
                    reasonCode = "not_ready",
                    priorAlpha = priorAlpha,
                    priorBeta = priorBeta
                )
            }
        }
    }
}
