package io.kopek.notify

import android.app.Activity
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

@InvokeArg
class HexArgs {
  lateinit var hex: String
}

/**
 * Notices while the app is closed: the Keystore key that wraps the app's
 * snapshot key, and (in the classes next to this one) the sealed plan the
 * alarms fire from. Called from Rust only.
 */
@TauriPlugin
class NotifyPlugin(private val activity: Activity) : Plugin(activity) {
  private val vault by lazy { NoticeVault(activity) }

  @Command
  fun wrap(invoke: Invoke) {
    try {
      val plain = unhex(invoke.parseArgs(HexArgs::class.java).hex)
      invoke.resolve(JSObject().put("hex", hex(vault.seal(plain))))
    } catch (ex: Exception) {
      invoke.reject("wrap failed: ${ex.message}")
    }
  }

  @Command
  fun unwrap(invoke: Invoke) {
    try {
      val sealed = unhex(invoke.parseArgs(HexArgs::class.java).hex)
      invoke.resolve(JSObject().put("hex", hex(vault.open(sealed))))
    } catch (ex: Exception) {
      invoke.reject("unwrap failed: ${ex.message}")
    }
  }

  private fun hex(bytes: ByteArray): String = bytes.joinToString("") { "%02x".format(it) }

  private fun unhex(text: String): ByteArray {
    require(text.length % 2 == 0) { "odd hex" }
    return ByteArray(text.length / 2) { index -> text.substring(index * 2, index * 2 + 2).toInt(16).toByte() }
  }
}
