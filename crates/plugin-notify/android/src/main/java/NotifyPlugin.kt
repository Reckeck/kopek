package io.kopek.notify

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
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

@InvokeArg
class OpenArgs {
  var open: Boolean = false
}

@InvokeArg
class CountArgs {
  var count: Int = 0
}

/**
 * Notices while the app is closed: the Keystore key that wraps the app's
 * snapshot key, the sealed plan the alarms fire from and the journal of what
 * they showed. Called from Rust only.
 */
@TauriPlugin
class NotifyPlugin(private val activity: Activity) : Plugin(activity) {
  private val vault by lazy { NoticeVault(activity) }
  private val store by lazy { NoticeStore(vault) }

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

  /** Keep the plan sealed, fire what is already due, arm the next alarm and the catch-up work. */
  @Command
  fun arm(invoke: Invoke) {
    try {
      val plan = NoticeCodec.planFromJson(invoke.getRawArgs())
      if (plan == null) {
        invoke.reject("arm failed: the plan is unreadable")
        return
      }
      store.arm(plan)
      NoticeRunner.armed(activity)
      invoke.resolve(JSObject())
    } catch (ex: Exception) {
      invoke.reject("arm failed: ${ex.message}")
    }
  }

  @Command
  fun disarm(invoke: Invoke) {
    try {
      store.disarm()
      NoticeRunner.disarmed(activity)
      invoke.resolve(JSObject())
    } catch (ex: Exception) {
      invoke.reject("disarm failed: ${ex.message}")
    }
  }

  /** The vault is open (the app tells the notices) or locked (the alarms do). */
  @Command
  fun setOpen(invoke: Invoke) {
    val open = invoke.parseArgs(OpenArgs::class.java).open
    val locked = NoticeGate.open && !open
    NoticeGate.open = open
    // Just locked: what came due in the last moments of the open vault and the app did not tell.
    if (locked) NoticeRunner.run(activity)
    invoke.resolve(JSObject())
  }

  /** What the alarms showed and the app has not acked, oldest first. */
  @Command
  fun takeShown(invoke: Invoke) {
    try {
      invoke.resolve(JSObject(NoticeCodec.journalToJson(store.journal())))
    } catch (ex: Exception) {
      invoke.reject("takeShown failed: ${ex.message}")
    }
  }

  @Command
  fun ackShown(invoke: Invoke) {
    try {
      store.ack(invoke.parseArgs(CountArgs::class.java).count)
      invoke.resolve(JSObject())
    } catch (ex: Exception) {
      invoke.reject("ackShown failed: ${ex.message}")
    }
  }

  @Command
  fun status(invoke: Invoke) {
    invoke.resolve(
      JSObject()
        .put("notificationsAllowed", NoticePoster(activity).allowed())
        .put("exactAlarmsAllowed", NoticeRunner.exactAllowed(activity))
        .put("keystoreOk", vault.healthy())
        .put("armed", try { store.plan() != null } catch (ex: Exception) { false }),
    )
  }

  /** The system page where exact alarms are allowed for this app (Android 12+). */
  @Command
  fun openExactAlarmSettings(invoke: Invoke) {
    try {
      val intent = if (Build.VERSION.SDK_INT >= 31) {
        Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${activity.packageName}"))
      } else {
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${activity.packageName}"))
      }
      activity.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      invoke.resolve(JSObject())
    } catch (ex: Exception) {
      invoke.reject("cannot open the alarm settings: ${ex.message}")
    }
  }

  private fun hex(bytes: ByteArray): String = bytes.joinToString("") { "%02x".format(it) }

  private fun unhex(text: String): ByteArray {
    require(text.length % 2 == 0) { "odd hex" }
    return ByteArray(text.length / 2) { index -> text.substring(index * 2, index * 2 + 2).toInt(16).toByte() }
  }
}
