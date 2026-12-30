package com.dhyan.app.sync

import org.junit.Assert.*
import org.junit.Test

class RelayEndpointTest {
    @Test fun releaseRequiresSecureEndpoint() {
        assertTrue(RelayEndpoint.isAllowed("wss://relay.example/ws", false))
        assertFalse(RelayEndpoint.isAllowed("ws://127.0.0.1/ws", false))
        assertFalse(RelayEndpoint.isAllowed("https://relay.example/ws", false))
    }
    @Test fun debugOnlyAllowsCleartextLoopbackAndEmulator() {
        assertTrue(RelayEndpoint.isAllowed("ws://127.0.0.1:8080/ws", true))
        assertTrue(RelayEndpoint.isAllowed("ws://10.0.2.2:8080/ws", true))
        assertTrue(RelayEndpoint.isAllowed("ws://192.168.1.10/ws", true))
        assertTrue(RelayEndpoint.isAllowed("ws://172.20.0.4:47823/ws", false))
        assertFalse(RelayEndpoint.isAllowed("ws://172.32.0.4/ws", false))
        assertFalse(RelayEndpoint.isAllowed("ws://192.168.1.10.example.com/ws", false))
        assertFalse(RelayEndpoint.isAllowed("ws://8.8.8.8/ws", false))
        org.junit.Assert.assertEquals("ws://192.168.1.20:47823/ws", RelayEndpoint.fromInput(" 192.168.1.20 "))
        org.junit.Assert.assertEquals("192.168.1.20", RelayEndpoint.forDisplay("ws://192.168.1.20:47823/ws"))
        org.junit.Assert.assertEquals("wss://relay.example/ws", RelayEndpoint.fromInput("wss://relay.example/ws"))
    }
    @Test fun rejectCredentialsQueriesFragmentsAndWrongPath() {
        for (url in listOf("wss://user:password@relay.example/ws", "wss://relay.example/ws?room=injected",
            "wss://relay.example/ws#fragment", "wss://relay.example/other", "invalid")) {
            assertFalse(RelayEndpoint.isAllowed(url, true))
        }
    }
}
