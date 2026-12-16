package io.kopek.bankpush

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import org.json.JSONObject

/**
 * Notifications waiting for the vault to open: one sealed file each, in the folder Android never backs up.
 * The key is a non-exportable AES key of the Keystore; it works while the phone is locked, because that is
 * when most notifications come. Nothing here logs a text.
 */
internal class CaptureQueue(context: Context) {
  private val folder = File(context.noBackupFilesDir, "bank_push")
  private val prefs: SharedPreferences = context.getSharedPreferences("kopek_bank_push", Context.MODE_PRIVATE)

  /** Packages of the banks the user switched on. */
  var allowed: Set<String>
    get() = prefs.getStringSet(ALLOWED, emptySet())?.toSet() ?: emptySet()
    set(packages) = prefs.edit().putStringSet(ALLOWED, packages).apply()

  /** Notifications lost because the queue was full, too old or could not be sealed. */
  val dropped: Int
    get() = prefs.getInt(DROPPED, 0)

  val lastCapture: Long
    get() = prefs.getLong(LAST, 0)

  fun size(): Int = files().size

  fun add(record: JSONObject) = synchronized(LOCK) {
    try {
      folder.mkdirs()
      val cipher = Cipher.getInstance(CIPHER)
      cipher.init(Cipher.ENCRYPT_MODE, key())
      val sealed = cipher.iv + cipher.doFinal(record.toString().toByteArray())
      val number = prefs.getLong(NEXT, 0)
      // On disk before the file: a number used twice would overwrite a record still waiting.
      prefs.edit().putLong(NEXT, number + 1).commit()
      val name = "%016d".format(number)
      val part = File(folder, "$name.part")
      part.writeBytes(sealed)
      if (!part.renameTo(File(folder, name + SUFFIX))) throw IllegalStateException("rename")
      prefs.edit().putLong(LAST, System.currentTimeMillis()).apply()
    } catch (_: Exception) {
      lose(1)
    }
    trim()
  }

  /** Every record that opens, oldest first, with the name [remove] takes. One that does not open is dropped. */
  fun read(): List<Pair<String, JSONObject>> = synchronized(LOCK) {
    trim()
    files().mapNotNull { file ->
      try {
        file.name to open(file.readBytes())
      } catch (_: Exception) {
        file.delete()
        lose(1)
        null
      }
    }
  }

  fun remove(names: List<String>) = synchronized(LOCK) {
    val wanted = names.toSet()
    files().filter { it.name in wanted }.forEach { it.delete() }
  }

  fun clear() = synchronized(LOCK) {
    folder.listFiles()?.forEach { it.delete() }
    prefs.edit().remove(DROPPED).remove(LAST).apply()
  }

  fun forgetDropped() = prefs.edit().remove(DROPPED).apply()

  private fun files(): List<File> =
    folder.listFiles { file -> file.name.endsWith(SUFFIX) }?.sortedBy { it.name } ?: emptyList()

  private fun trim() {
    val oldest = System.currentTimeMillis() - MAX_AGE_MS
    val (old, fresh) = files().partition { it.lastModified() < oldest }
    val gone = old + fresh.take(maxOf(0, fresh.size - MAX_FILES))
    gone.forEach { it.delete() }
    lose(gone.size)
  }

  private fun lose(count: Int) {
    if (count > 0) prefs.edit().putInt(DROPPED, dropped + count).apply()
  }

  private fun open(sealed: ByteArray): JSONObject {
    val cipher = Cipher.getInstance(CIPHER)
    cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, sealed.copyOfRange(0, IV_BYTES)))
    return JSONObject(String(cipher.doFinal(sealed.copyOfRange(IV_BYTES, sealed.size))))
  }

  private fun key(): SecretKey {
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (store.getKey(KEY, null) as? SecretKey)?.let { return it }
    val spec = KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
      .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
      .setKeySize(256)
      .build()
    return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
      init(spec)
      generateKey()
    }
  }

  private companion object {
    /** The listener and the plugin each hold a queue over the same folder. */
    val LOCK = Any()
    const val KEY = "kopek-bank-push"
    const val CIPHER = "AES/GCM/NoPadding"
    const val IV_BYTES = 12
    const val SUFFIX = ".bin"
    const val MAX_FILES = 500
    const val MAX_AGE_MS = 14L * 24 * 60 * 60 * 1000
    const val ALLOWED = "allowed"
    const val DROPPED = "dropped"
    const val LAST = "last"
    const val NEXT = "next"
  }
}
