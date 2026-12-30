package com.dhyan.app.sync

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PairingLinkTest {
    /** The laptop's test builds these same strings. */
    @Test fun readsWhatTheLaptopShows() {
        assertEquals(
            PairingLink("ABC234", listOf("wss://hunch-relay.example.workers.dev/ws")),
            PairingLink.parse("hunch://pair?c=ABC234&r=wss%3A%2F%2Fhunch-relay.example.workers.dev%2Fws", false),
        )
        assertEquals(
            listOf("ws://192.168.1.7:47823/ws", "ws://10.0.0.5:47823/ws"),
            PairingLink.parse("hunch://pair?c=ABC234&r=ws%3A%2F%2F192.168.1.7%3A47823%2Fws&r=ws%3A%2F%2F10.0.0.5%3A47823%2Fws", false)?.relays,
        )
    }

    @Test fun ignoresOtherCodesAndUnsafeAddresses() {
        assertNull(PairingLink.parse("https://example.com", false))
        assertNull(PairingLink.parse("hunch://pair?c=ABC234", false))
        assertNull(PairingLink.parse("hunch://pair?c=ABC234&r=ws%3A%2F%2F8.8.8.8%3A47823%2Fws", false))
        assertNull(PairingLink.parse("hunch://pair?c=AB&r=wss%3A%2F%2Fx.example%2Fws", false))
        assertNull(PairingLink.parse("hunch://pair?c=ABC01!&r=wss%3A%2F%2Fx.example%2Fws", false))
    }
}
