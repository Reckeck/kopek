package io.kopek.notify

import android.content.Context
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import android.util.Log
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Everything the plugin keeps at rest goes through here: a non-exportable
 * AES-256-GCM key in the Android Keystore (StrongBox when the phone has one,
 * else the TEE) and the files sealed with it, `iv(12) ‖ ciphertext+tag`.
 *
 * The key asks for no user authentication: a boot receiver and an alarm must
 * open the plan with nobody at the phone. It does not leave the device, so a
 * restored backup cannot be opened and counts as a first start; the files
 * live in `noBackupFilesDir` for the same reason.
 */
class NoticeVault(context: Context) {
  private val dir = File(context.applicationContext.noBackupFilesDir, DIR)

  /** `plain` sealed with the Keystore key. Throws when the Keystore refuses. */
  fun seal(plain: ByteArray): ByteArray {
    val cipher = Cipher.getInstance(TRANSFORMATION)
    cipher.init(Cipher.ENCRYPT_MODE, key())
    return cipher.iv + cipher.doFinal(plain)
  }

  /** The inverse of [seal]. Throws on a foreign, cut or tampered blob. */
  fun open(sealed: ByteArray): ByteArray {
    require(sealed.size > IV_LEN) { "sealed blob is too short" }
    val cipher = Cipher.getInstance(TRANSFORMATION)
    cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(TAG_BITS, sealed, 0, IV_LEN))
    return cipher.doFinal(sealed, IV_LEN, sealed.size - IV_LEN)
  }

  /** Whether the Keystore gives a key that seals and opens. */
  fun healthy(): Boolean =
    try {
      val probe = byteArrayOf(1, 2, 3)
      open(seal(probe)).contentEquals(probe)
    } catch (ex: Exception) {
      Log.w(TAG, "keystore is not usable: ${ex.message}")
      false
    }

  /** The content of a sealed file; `null` when absent or unreadable (it is then dropped). */
  fun read(name: String): ByteArray? {
    val file = File(dir, name)
    if (!file.exists()) return null
    return try {
      open(AtomicFile(file).readFully())
    } catch (ex: Exception) {
      Log.w(TAG, "$name is unreadable, dropped: ${ex.message}")
      AtomicFile(file).delete()
      null
    }
  }

  /** Seal `plain` into a file, whole or not at all. */
  fun write(name: String, plain: ByteArray) {
    val sealed = seal(plain)
    dir.mkdirs()
    val file = AtomicFile(File(dir, name))
    val stream = file.startWrite()
    try {
      stream.write(sealed)
      file.finishWrite(stream)
    } catch (ex: Exception) {
      file.failWrite(stream)
      throw ex
    }
  }

  fun delete(name: String) {
    AtomicFile(File(dir, name)).delete()
  }

  private fun key(): SecretKey {
    synchronized(LOCK) {
      val store = KeyStore.getInstance(KEYSTORE).apply { load(null) }
      (store.getKey(ALIAS, null) as? SecretKey)?.let { return it }
      val spec = { strongBox: Boolean ->
        KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
          .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
          .setKeySize(256)
          .apply { if (strongBox && Build.VERSION.SDK_INT >= 28) setIsStrongBoxBacked(true) }
          .build()
      }
      val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
      return try {
        generator.init(spec(true))
        generator.generateKey()
      } catch (ex: Exception) {
        Log.i(TAG, "no StrongBox, using the TEE: ${ex.message}")
        generator.init(spec(false))
        generator.generateKey()
      }
    }
  }

  companion object {
    const val PLAN = "plan.bin"
    const val STATE = "state.bin"
    const val JOURNAL = "journal.bin"

    private const val TAG = "KopekNotify"
    private const val DIR = "notify"
    private const val ALIAS = "kopek-notify-key"
    private const val KEYSTORE = "AndroidKeyStore"
    private const val TRANSFORMATION = "AES/GCM/NoPadding"
    private const val IV_LEN = 12
    private const val TAG_BITS = 128
    /** Two threads (the plugin and a receiver) must not both generate the key. */
    private val LOCK = Any()
  }
}
