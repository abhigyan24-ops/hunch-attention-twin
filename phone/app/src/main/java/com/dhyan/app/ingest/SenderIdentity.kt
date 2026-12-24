package com.dhyan.app.ingest

import android.content.Context
import java.security.SecureRandom

/** Turns a sender's name into a hash. Settings and the notification listener must use the same one. */
object SenderIdentity {
    private const val PREFS = "hunch_sender_identity"
    private const val KEY_SALT = "salt"

    /** Random per installation, so a hash cannot be matched against another phone's list. */
    @Synchronized
    fun salt(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        prefs.getString(KEY_SALT, null)?.let { return it }
        val bytes = ByteArray(16).also { SecureRandom().nextBytes(it) }
        return bytes.joinToString("") { "%02x".format(it) }
            .also { prefs.edit().putString(KEY_SALT, it).commit() }
    }

    /** "  Asha  RAO " and "Asha Rao" are the same person. */
    fun normalize(name: String): String = name.trim().replace(Regex("\\s+"), " ").lowercase()

    fun hash(name: String, salt: String): String = AppCategorizer.senderHash(normalize(name), salt)
}
