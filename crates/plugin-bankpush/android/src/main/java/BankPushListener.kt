package io.kopek.bankpush

import android.app.Notification
import android.content.ComponentName
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.util.concurrent.Executors
import org.json.JSONObject

/**
 * Sees every notification, as Android gives no narrower access, and looks into those of the banks switched on
 * only: the package is checked before anything is read. It parses nothing and touches no notification.
 * It runs without the app's window and without the Rust core.
 */
class BankPushListener : NotificationListenerService() {
  private val worker = Executors.newSingleThreadExecutor()

  override fun onListenerConnected() {
    current = this
    snapshot()
  }

  override fun onListenerDisconnected() {
    current = null
    requestRebind(ComponentName(this, BankPushListener::class.java))
  }

  override fun onDestroy() {
    current = null
    worker.shutdown()
    super.onDestroy()
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn != null) take(sbn)
  }

  /** What is still in the shade; a notification taken before is recognised by the core. */
  fun snapshot() {
    val shown = try {
      activeNotifications
    } catch (_: Exception) {
      null
    }
    shown?.forEach { take(it) }
  }

  private fun take(sbn: StatusBarNotification) {
    val queue = CaptureQueue(applicationContext)
    if (sbn.packageName !in queue.allowed) return
    val notification = sbn.notification ?: return
    val skipped = Notification.FLAG_GROUP_SUMMARY or Notification.FLAG_ONGOING_EVENT
    if (notification.flags and skipped != 0) return
    val extras = notification.extras ?: return
    val text = { name: String -> extras.getCharSequence(name)?.toString()?.take(MAX_TEXT) ?: "" }
    val record = JSONObject()
      .put("package", sbn.packageName)
      .put("key", sbn.key)
      .put("postedMs", sbn.postTime)
      .put("title", text(Notification.EXTRA_TITLE))
      .put("text", text(Notification.EXTRA_TEXT))
      .put("bigText", text(Notification.EXTRA_BIG_TEXT))
    if (!worker.isShutdown) worker.execute { queue.add(record) }
  }

  companion object {
    private const val MAX_TEXT = 2048

    /** The connected listener; `null` when the system let go of it. */
    @Volatile
    var current: BankPushListener? = null
      private set
  }
}
