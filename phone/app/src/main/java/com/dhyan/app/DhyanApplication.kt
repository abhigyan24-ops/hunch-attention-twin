package com.dhyan.app

import android.app.Application
import com.dhyan.app.actuator.ActuationCoordinator
import com.dhyan.app.actuator.AndroidNotificationGateway
import com.dhyan.app.actuator.FocusLeaseController
import com.dhyan.app.actuator.KillSwitchController
import com.dhyan.app.actuator.PhoneControlImpl
import com.dhyan.app.actuator.RoomHeldStore
import com.dhyan.app.actuator.release.WorkManagerReleaseJobScheduler
import com.dhyan.app.collectors.NotifCollector
import com.dhyan.app.data.DhyanDatabase
import com.dhyan.app.data.RoomDecisionLogStore
import com.dhyan.app.data.RoomParamPersistence
import com.dhyan.app.ingest.EpisodeRuntime
import com.dhyan.app.sync.SyncManager
import com.dhyan.app.sync.data.DeviceIdProvider
import com.dhyan.app.twin.decision.DecisionPipeline
import com.dhyan.app.twin.decision.ImportanceModel
import com.dhyan.app.twin.decision.ModelImportanceProvider
import com.dhyan.app.twin.decision.TwinEngineLossPredictor
import com.dhyan.app.twin.params.InMemoryParamStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import com.dhyan.app.actuator.HeldReleaser
import com.dhyan.app.actuator.NotificationGateway
import com.dhyan.app.qs.CompanionPreferences
import com.dhyan.app.session.SessionMonitor
import com.dhyan.app.ui.model.LiveContextHolder
import com.dhyan.app.ui.model.PolicySettingsHolder
import com.dhyan.app.ui.model.UserSettings
import org.koin.android.ext.koin.androidContext
import org.koin.core.context.startKoin

class DhyanApplication : Application() {

    companion object {
        lateinit var syncManager: SyncManager
            private set
        var episodeRuntime: EpisodeRuntime? = null
            private set
        var notificationGateway: NotificationGateway? = null
            private set
    }

    override fun onCreate() {
        super.onCreate()
        com.dhyan.app.sync.data.WireSchemas.current = com.dhyan.app.sync.data.WireSchemas { name ->
            assets.open("wire/$name").bufferedReader().use { it.readText() }
        }
        startKoin {
            androidContext(this@DhyanApplication)
        }

        UserSettings.restore(this)
        initializePipeline()
    }

    private fun initializePipeline() {
        // Enforce unique persistent device ID per installation in SharedPreferences
        DeviceIdProvider.getDeviceId(this)

        val db = DhyanDatabase.getInstance(this)
        val persistence = RoomParamPersistence(db.paramDao())
        val paramStore = InMemoryParamStore(persistence)
        val importanceModel = ImportanceModel()
        val lossPredictor = TwinEngineLossPredictor(paramStore)
        val importanceProvider = ModelImportanceProvider(importanceModel)
        val decisionPipeline = DecisionPipeline(lossPredictor, importanceProvider, zone = java.time.ZoneId.systemDefault())

        val heldStore = RoomHeldStore(db.heldNotifDao())
        val gateway = AndroidNotificationGateway()
        val releaseScheduler = WorkManagerReleaseJobScheduler(this)
        val coordinator = ActuationCoordinator(heldStore, gateway, decisionPipeline, releaseScheduler)
        val decisionLogStore = RoomDecisionLogStore(db.decisionDao())

        NotifCollector.decisionProvider = decisionPipeline
        NotifCollector.decisionLogStore = decisionLogStore
        NotifCollector.coordinator = coordinator
        NotifCollector.importanceProvider = importanceProvider
        NotifCollector.appLabelDaoInstance = db.appLabelDao()
        NotifCollector.heldNotifDaoInstance = db.heldNotifDao()
        NotifCollector.gatewayInstance = gateway
        NotifCollector.releaseScheduler = releaseScheduler
        notificationGateway = gateway

        // Initialize FocusLeaseController singleton
        val focusLeaseController = FocusLeaseController.getInstance(this)

        val phoneControl = PhoneControlImpl(
            heldStore = heldStore,
            killSwitchController = KillSwitchController(heldStore, releaseScheduler, gateway),
            gateway = gateway
        )
        val desk = com.dhyan.app.share.ShareToDeskManager(this)
        syncManager = SyncManager(
            nextDeskItem = desk::nextToSend,
            deskDelivered = desk::delivered,
            db = db,
            phoneControl = phoneControl,
            focusLeaseController = focusLeaseController
        )

        val runtime = EpisodeRuntime(paramStore)
        episodeRuntime = runtime
        syncManager.attachEventStreamAdapter(runtime.eventStreamAdapter)

        val appScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
        CompanionPreferences.savedSession(this)?.let { syncManager.contextFuser.updateDeclaredSession(it) }
        SessionMonitor(this, HeldReleaser(heldStore, gateway)) {
            if (syncManager.contextFuser.hasPhoneSession()) syncManager.endFocusSession()
        }.start(appScope, LiveContextHolder.snapshot)
        appScope.launch {
            db.heldNotifDao().observeActive().map { it.size }.distinctUntilChanged()
                .collect { CompanionPreferences.setHeldCount(this@DhyanApplication, it) }
        }
        appScope.launch {
            PolicySettingsHolder.settingsFlow.drop(1).collect { UserSettings.save(this@DhyanApplication, it) }
        }
        releaseScheduler.schedulePeriodicSweep()

        CoroutineScope(Dispatchers.IO).launch {
            try {
                paramStore.load()
                val vips = db.vipDao().allHashes().toSet()
                NotifCollector.vipHashSet = vips
            } catch (_: Exception) {
            }
        }
    }
}
