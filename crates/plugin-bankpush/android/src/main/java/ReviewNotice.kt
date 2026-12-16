package io.kopek.bankpush

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.os.Build
import org.json.JSONArray

/**
 * The app's own notice that something waits for review: a count, with no sum, shop or card. One notice is updated in
 * place and makes no sound, as the bank has just made one. The words come from Rust, in the language of the app.
 */
internal class ReviewNotice(private val context: Context) {
  private val prefs = context.getSharedPreferences("kopek_bank_notice", Context.MODE_PRIVATE)
  private val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  fun words(words: NoticeArgs?) {
    if (words == null) {
      prefs.edit().remove(CHANNEL_NAME).remove(TITLE).remove(TEXT).apply()
      reviewed()
      return
    }
    prefs.edit()
      .putString(CHANNEL_NAME, words.channel)
      .putString(TITLE, words.title)
      .putString(TEXT, words.text)
      .apply()
  }

  /** `id`: the delivery. The system hands over what is still shown again after every reconnect. */
  fun captured(id: Int) = synchronized(LOCK) {
    val told = JSONArray(prefs.getString(TOLD, "[]"))
    val ids = (0 until told.length()).map { told.getInt(it) }
    if (id in ids) return
    val count = prefs.getInt(COUNT, 0) + 1
    prefs.edit()
      .putString(TOLD, JSONArray((ids + id).takeLast(MAX_TOLD)).toString())
      .putInt(COUNT, count)
      .apply()
    // The open app shows the inbox itself.
    if (!BankPushPlugin.visible) show(count)
  }

  /** The vault has everything now. */
  fun reviewed() = synchronized(LOCK) {
    prefs.edit().remove(COUNT).apply()
    manager.cancel(NOTICE_ID)
  }

  private fun show(count: Int) {
    val title = prefs.getString(TITLE, null) ?: return
    val text = (prefs.getString(TEXT, null) ?: return).replace("{count}", count.toString())
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
      PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_IMMUTABLE)
    }
    val notice = builder()
      .setSmallIcon(context.applicationInfo.icon)
      .setContentTitle(title)
      .setContentText(text)
      .setNumber(count)
      .setAutoCancel(true)
      .setOnlyAlertOnce(true)
      .setContentIntent(open)
      .build()
    try {
      manager.notify(NOTICE_ID, notice)
    } catch (_: SecurityException) {
      // Notices are not allowed: the inbox still shows what waits.
    }
  }

  private fun builder(): Notification.Builder {
    if (Build.VERSION.SDK_INT < 26) {
      @Suppress("DEPRECATION")
      return Notification.Builder(context).setPriority(Notification.PRIORITY_LOW)
    }
    val name = prefs.getString(CHANNEL_NAME, null) ?: "Kopek"
    manager.createNotificationChannel(NotificationChannel(CHANNEL, name, NotificationManager.IMPORTANCE_LOW))
    return Notification.Builder(context, CHANNEL)
  }

  private companion object {
    val LOCK = Any()
    const val CHANNEL = "kopek-bank-review"
    const val NOTICE_ID = 7318
    const val MAX_TOLD = 200
    const val CHANNEL_NAME = "channel"
    const val TITLE = "title"
    const val TEXT = "text"
    const val COUNT = "count"
    const val TOLD = "told"
  }
}
