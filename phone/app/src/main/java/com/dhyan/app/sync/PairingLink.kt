package com.dhyan.app.sync

import com.dhyan.app.sync.crypto.SyncCrypto
import java.net.URI
import java.net.URLDecoder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** What the laptop's QR code says: the pairing code and the addresses its relay answers on. */
data class PairingLink(val code: String, val relays: List<String>) {
    /** The first address that answers. A hosted relay has only one, so it is used as it is. */
    suspend fun reachableRelay(): String = withContext(Dispatchers.IO) {
        if (relays.size == 1) relays[0] else relays.firstOrNull(LaptopFinder::reachable) ?: relays[0]
    }

    companion object {
        /** Null for anything that is not a Hunch code, or that points somewhere the phone may not connect. */
        fun parse(text: String, debug: Boolean): PairingLink? = runCatching {
            val uri = URI(text.trim())
            if (uri.scheme != "hunch" || uri.host != "pair") return null
            val pairs = uri.rawQuery.split("&").map { it.substringBefore('=') to URLDecoder.decode(it.substringAfter('='), "UTF-8") }
            val code = pairs.firstOrNull { it.first == "c" }?.second?.uppercase()
                ?.takeIf { it.length == 6 && it.all { c -> c in SyncCrypto.CODE_ALPHABET } } ?: return null
            val relays = pairs.filter { it.first == "r" }.map { it.second }.filter { RelayEndpoint.isAllowed(it, debug) }.take(4)
            if (relays.isEmpty()) null else PairingLink(code, relays)
        }.getOrNull()
    }
}
