package com.dhyan.app.sync

import com.dhyan.app.personas.json.JsonReader
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.Socket
import java.net.URI
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Finds the laptop on the Wi-Fi by asking the local network, so nobody types an address.
 * A new phone only learns where to try: pairing still needs the code and the matching digits.
 * A paired phone believes an answer only if it is signed with the pairing key. The signature does not cover the
 * laptop's address, so a device on the same Wi-Fi could pass an answer on and sit in the middle. It still cannot
 * read or forge frames.
 */
object LaptopFinder {
    fun findHash(sid: String, nonce: String): String = MessageDigest.getInstance("SHA-256")
        .digest("hunch-find|$sid|$nonce".toByteArray()).joinToString("") { "%02x".format(it) }

    fun hereProof(key: ByteArray, nonce: String, port: Int): String {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(key, "HmacSHA256"))
        return Base64.getEncoder().encodeToString(mac.doFinal("hunch-here|$nonce|$port".toByteArray()))
    }

    /** The relay address an answer points to, or null if it should be ignored. */
    fun accept(reply: String, host: String, key: ByteArray?, nonce: String): String? {
        if (!RelayEndpoint.isPrivateLan(host)) return null
        val map = runCatching { JsonReader.parse(reply) as? Map<*, *> }.getOrNull() ?: return null
        if ((map["hunch"] as? Number)?.toInt() != 1) return null
        val port = (map["here"] as? Number)?.toInt()?.takeIf { it in 1..65535 } ?: return null
        if (key != null) {
            val proof = map["proof"] as? String ?: return null
            if (!MessageDigest.isEqual(proof.toByteArray(), hereProof(key, nonce, port).toByteArray())) return null
        }
        return "ws://$host:$port/ws"
    }

    /**
     * A computer can answer from an adapter the phone cannot reach, such as one belonging to a virtual machine,
     * so an address counts only once a connection to it opens.
     */
    fun reachable(url: String): Boolean = runCatching {
        val uri = URI(url)
        Socket().use { it.connect(InetSocketAddress(uri.host, uri.port), 700) }
        true
    }.getOrDefault(false)

    /**
     * What the address field should hold after a search. Anything the person typed stays. A saved address from
     * an earlier try is replaced by one that answers now, but a hosted server's address is left alone.
     */
    fun fill(current: String, typed: Boolean, found: String?): String =
        if (typed || found == null || current.startsWith("wss://")) current else RelayEndpoint.forDisplay(found)

    /** A laptop that is waiting for a new phone. */
    suspend fun findForPairing(): String? = ask(null) { """{"hunch":1,"find":"pair"}""" }

    /** The laptop this phone is already paired with. */
    suspend fun findPaired(sid: String, key: ByteArray): String? =
        ask(key) { nonce -> """{"hunch":1,"find":"${findHash(sid, nonce)}","n":"$nonce"}""" }

    private suspend fun ask(key: ByteArray?, question: (String) -> String): String? = withContext(Dispatchers.IO) {
        runCatching {
            val nonce = Base64.getEncoder().encodeToString(ByteArray(16).also(SecureRandom()::nextBytes))
            val data = question(nonce).toByteArray()
            DatagramSocket().use { socket ->
                socket.broadcast = true
                socket.soTimeout = 1500
                for (target in broadcastAddresses()) {
                    runCatching { socket.send(DatagramPacket(data, data.size, target, RelayEndpoint.LOCAL_PORT)) }
                }
                val buffer = ByteArray(512)
                val deadline = System.nanoTime() + 1_500_000_000L
                var found: String? = null
                while (found == null && System.nanoTime() < deadline) {
                    val packet = DatagramPacket(buffer, buffer.size)
                    socket.receive(packet)
                    found = accept(String(packet.data, 0, packet.length), packet.address.hostAddress.orEmpty(), key, nonce)
                        ?.takeIf(::reachable)
                }
                found
            }
        }.getOrNull()
    }

    private fun broadcastAddresses(): List<InetAddress> {
        val own = runCatching {
            NetworkInterface.getNetworkInterfaces().asSequence()
                .filter { it.isUp && !it.isLoopback }
                .flatMap { it.interfaceAddresses.asSequence() }
                .mapNotNull { it.broadcast }
                .toList()
        }.getOrDefault(emptyList())
        return (own + InetAddress.getByName("255.255.255.255")).distinct()
    }
}
