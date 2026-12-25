package io.kopek.notify

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/** Puts the notices of a firing on the screen. */
class NoticePoster(private val context: Context) {
  private val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  /** Whether the system would show a notice: the permission (Android 13+) and the app's switch. */
  fun allowed(): Boolean = NotificationManagerCompat.from(context).areNotificationsEnabled()

  fun post(plan: Plan, delivery: Delivery) {
    channel(plan)
    for (notice in delivery.singles) {
      show(plan, idOf(notice.key), notice.title, notice.body)
    }
    if (delivery.summarized.isNotEmpty()) {
      show(plan, SUMMARY_ID, plan.summaryTitle, NoticePlan.summaryBody(plan, delivery.summarized.size))
    }
  }

  private fun show(plan: Plan, id: Int, title: String, body: String) {
    // What a locked screen shows when the system hides private notifications:
    // the title and no name or sum, whatever the app's own setting says.
    val public = NotificationCompat.Builder(context, plan.channelId)
      .setSmallIcon(R.drawable.ic_kopek_notice)
      .setContentTitle(title)
      .setContentText(plan.hiddenBody)
      .build()
    val notification = NotificationCompat.Builder(context, plan.channelId)
      .setSmallIcon(R.drawable.ic_kopek_notice)
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setPublicVersion(public)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
      .setPriority(NotificationCompat.PRIORITY_DEFAULT)
      .setAutoCancel(true)
      .setContentIntent(launch())
      .build()
    try {
      manager.notify(id, notification)
    } catch (ex: SecurityException) {
      // The permission went away between the check and here: the app tells it at unlock.
    }
  }

  private fun channel(plan: Plan) {
    if (Build.VERSION.SDK_INT < 26) return
    val channel = NotificationChannel(plan.channelId, plan.channelName, NotificationManager.IMPORTANCE_DEFAULT)
    channel.description = plan.channelDescription
    // Creating an existing channel only renames it: the user's own settings stay.
    manager.createNotificationChannel(channel)
  }

  /** A tap opens the app, which starts at its unlock screen. */
  private fun launch(): PendingIntent? {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
    return PendingIntent.getActivity(
      context,
      0,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  companion object {
    /** One notice, one id: showing the same key again replaces it instead of doubling. */
    fun idOf(key: String): Int = key.hashCode()

    private val SUMMARY_ID = idOf("kopek-notify-summary")
  }
}
