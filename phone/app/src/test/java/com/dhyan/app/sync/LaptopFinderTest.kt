package com.dhyan.app.sync

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.assertNull
import org.junit.Test

class LaptopFinderTest {
    private val key = ByteArray(32) { 7 }
    private val nonce = "AQEBAQEBAQEBAQEBAQEBAQ=="

    /** The laptop's test checks these same two values. */
    @Test fun matchesTheLaptop() {
        assertEquals("239f2b73a1e8c92061119be69203cf056b5478951c8d57188e7b3c45a27c0079", LaptopFinder.findHash("b".repeat(64), nonce))
        assertEquals("6fn1x4V2zitOnn64pfv/oowKo+cS7PUYt/pdmiAfcwk=", LaptopFinder.hereProof(key, nonce, 47823))
    }

    @Test fun believesOnlyASignedAnswerOnceItIsPaired() {
        val signed = """{"hunch":1,"here":47823,"proof":"${LaptopFinder.hereProof(key, nonce, 47823)}"}"""
        assertEquals("ws://192.168.1.20:47823/ws", LaptopFinder.accept(signed, "192.168.1.20", key, nonce))
        assertNull(LaptopFinder.accept(signed, "8.8.8.8", key, nonce))
        assertNull(LaptopFinder.accept(signed, "192.168.1.20", ByteArray(32), nonce))
        assertNull(LaptopFinder.accept("""{"hunch":1,"here":47823}""", "192.168.1.20", key, nonce))
        assertNull(LaptopFinder.accept("junk", "192.168.1.20", null, nonce))
    }

    @Test fun anAddressCountsOnlyIfAConnectionOpens() {
        val server = java.net.ServerSocket(0, 1, java.net.InetAddress.getByName("127.0.0.1"))
        val url = "ws://127.0.0.1:${server.localPort}/ws"
        assertTrue(LaptopFinder.reachable(url))
        server.close()
        assertFalse(LaptopFinder.reachable(url))
    }

    @Test fun aSearchReplacesAStaleAddressButNeverATypedOne() {
        val found = "ws://192.168.1.20:47823/ws"
        assertEquals("192.168.1.20", LaptopFinder.fill("", false, found))
        assertEquals("192.168.1.20", LaptopFinder.fill("192.168.56.1", false, found))
        assertEquals("192.168.1.9", LaptopFinder.fill("192.168.1.9", true, found))
        assertEquals("wss://relay.example/ws", LaptopFinder.fill("wss://relay.example/ws", false, found))
        assertEquals("192.168.56.1", LaptopFinder.fill("192.168.56.1", false, null))
    }
}
