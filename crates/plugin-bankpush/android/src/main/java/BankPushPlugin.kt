package io.kopek.bankpush

import android.app.Activity
import android.content.ComponentName
import android.content.Intent
import android.os.Build
import android.provider.Settings
import android.service.notification.NotificationListenerService
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.NotificationManagerCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import kotlin.concurrent.thread

@InvokeArg
class NoticeArgs {
  var channel: String = ""
  var title: String = ""
  var text: String = ""
}

@InvokeArg
class AllowArgs {
  var packages: Array<String> = emptyArray()
  var notice: NoticeArgs? = null
}

@InvokeArg
class RemoveArgs {
  var names: Array<String> = emptyArray()
}

/** Called from Rust only; the webview has no way here. */
@TauriPlugin
class BankPushPlugin(private val activity: Activity) : Plugin(activity) {
  private val queue by lazy { CaptureQueue(activity.applicationContext) }
  private val notice by lazy { ReviewNotice(activity.applicationContext) }
  private val listener by lazy { ComponentName(activity, BankPushListener::class.java) }

  override fun onResume(activity: AppCompatActivity) {
    visible = true
  }

  override fun onPause(activity: AppCompatActivity) {
    visible = false
  }

  private fun granted(): Boolean =
    NotificationManagerCompat.getEnabledListenerPackages(activity).contains(activity.packageName)

  @Command
  fun state(invoke: Invoke) {
    invoke.resolve(
      JSObject()
        .put("granted", granted())
        .put("connected", BankPushListener.current != null)
        .put("waiting", queue.size())
        .put("dropped", queue.dropped)
        .put("lastCapture", queue.lastCapture)
    )
  }

  /** The system's page of this access; Android lets no app grant it to itself. */
  @Command
  fun openSettings(invoke: Invoke) {
    val pages = mutableListOf(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
    if (Build.VERSION.SDK_INT >= 30) {
      pages.add(
        0,
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
          .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, listener.flattenToString())
      )
    }
    for (page in pages) {
      try {
        activity.startActivity(page)
        invoke.resolve(JSObject())
        return
      } catch (_: Exception) {
        // The next page is the general one.
      }
    }
    invoke.reject("no notification access page")
  }

  /** The apps of the launcher, without this one. Their names are read from each package, so not on the main thread. */
  @Command
  fun apps(invoke: Invoke) {
    thread {
      try {
        val manager = activity.packageManager
        val notifying = BankPushListener.current?.notifying() ?: emptySet()
        val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val apps = JSArray()
        manager.queryIntentActivities(launcher, 0)
          .map { it.activityInfo.applicationInfo }
          .distinctBy { it.packageName }
          .filter { it.packageName != activity.packageName }
          .forEach {
            apps.put(
              JSObject()
                .put("package", it.packageName)
                .put("name", manager.getApplicationLabel(it).toString())
                .put("notifies", it.packageName in notifying)
            )
          }
        invoke.resolve(JSObject().put("apps", apps))
      } catch (error: Exception) {
        invoke.reject("the apps cannot be listed: ${error.javaClass.simpleName}")
      }
    }
  }

  @Command
  fun allow(invoke: Invoke) {
    val args = invoke.parseArgs(AllowArgs::class.java)
    queue.allowed = args.packages.toSet()
    notice.words(args.notice)
    invoke.resolve(JSObject())
  }

  /** Takes what is still shown and asks the system to bind the listener again when it let go of it. */
  @Command
  fun refresh(invoke: Invoke) {
    val connected = BankPushListener.current
    if (connected != null) {
      connected.snapshot()
    } else if (granted()) {
      NotificationListenerService.requestRebind(listener)
    }
    invoke.resolve(JSObject())
  }

  @Command
  fun read(invoke: Invoke) {
    val records = JSArray()
    for ((name, record) in queue.read()) records.put(record.put("name", name))
    invoke.resolve(JSObject().put("records", records))
  }

  /** The core has these records now. */
  @Command
  fun remove(invoke: Invoke) {
    queue.remove(invoke.parseArgs(RemoveArgs::class.java).names.toList())
    queue.forgetDropped()
    notice.reviewed()
    invoke.resolve(JSObject())
  }

  @Command
  fun clear(invoke: Invoke) {
    queue.clear()
    notice.reviewed()
    invoke.resolve(JSObject())
  }

  companion object {
    /** The app is on the screen. */
    @Volatile
    var visible = false
      private set
  }
}
