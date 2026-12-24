package com.dhyan.app.ui.model

import com.dhyan.app.twin.decision.PolicyMode
import com.dhyan.app.twin.decision.PolicySettings
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class UserSettingsTest {
    @Test fun `every choice survives a restart`() {
        val saved = PolicySettings(
            mode = PolicyMode.LIVE, killSwitch = true, kappaDPerHour = 2.5, explorationEnabled = true,
            digestIntervalMin = 45, allowListPackages = setOf("a.b", "c.d")
        )
        val back = UserSettings.decode(UserSettings.encode(saved))
        assertEquals(UserSettings.encode(saved), UserSettings.encode(back))
        assertEquals(saved.allowListPackages, back.allowListPackages)
    }

    @Test fun `missing or damaged values use safe defaults`() {
        val empty = UserSettings.decode(emptyMap())
        assertEquals(PolicyMode.OFF, empty.mode)
        assertTrue(empty.allowListPackages.isEmpty())
        val broken = UserSettings.decode(mapOf("mode" to "SOMETHING", "kappa" to "NaN", "digest_interval" to "-5"))
        assertEquals(UserSettings.encode(PolicySettings()), UserSettings.encode(broken))
    }
}
