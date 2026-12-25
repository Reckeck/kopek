package io.kopek.notify

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

/** Whether the vault is open in this process. A dead process reads as locked, which it is. */
object NoticeGate {
  @Volatile var open = false
}

/** Fires the plan and keeps its two wake-ups armed: the exact alarm and the periodic catch-up. */
object NoticeRunner {
  private const val TAG = "KopekNotify"
  private const val WORK = "kopek-notify-catch-up"
  private const val CATCH_UP_MINUTES = 15L

  /** Show what is due and arm the alarm of the next notice. Never throws: it runs in receivers. */
  fun run(context: Context) {
    try {
      val app = context.applicationContext
      val poster = NoticePoster(app)
      val fired = NoticeFiring.fire(
        NoticeStore(NoticeVault(app)),
        System.currentTimeMillis(),
        open = NoticeGate.open,
        canPost = poster.allowed(),
        post = poster::post,
      )
      alarm(app, fired.nextAtMs)
    } catch (ex: Exception) {
      Log.w(TAG, "firing failed: ${ex.message}")
    }
  }

  /** A plan was kept: fire what is already due, arm the next alarm and the catch-up work. */
  fun armed(context: Context) {
    run(context)
    val work = PeriodicWorkRequestBuilder<NoticeCatchUpWorker>(CATCH_UP_MINUTES, TimeUnit.MINUTES).build()
    WorkManager.getInstance(context.applicationContext)
      .enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, work)
  }

  fun disarmed(context: Context) {
    alarm(context.applicationContext, null)
    WorkManager.getInstance(context.applicationContext).cancelUniqueWork(WORK)
  }

  fun exactAllowed(context: Context): Boolean {
    val alarms = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    return Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()
  }

  /** One alarm at a time: at `atMs`, or none. Exact when the system lets, else in its own window. */
  private fun alarm(context: Context, atMs: Long?) {
    val alarms = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val intent = PendingIntent.getBroadcast(
      context,
      0,
      Intent(context, NoticeAlarmReceiver::class.java),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    if (atMs == null) {
      alarms.cancel(intent)
      return
    }
    try {
      if (exactAllowed(context)) {
        alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, intent)
        return
      }
    } catch (ex: SecurityException) {
      Log.i(TAG, "exact alarms refused, using an inexact one: ${ex.message}")
    }
    alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, intent)
  }
}

/** The alarm of the earliest notice went off. */
class NoticeAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    NoticeRunner.run(context)
  }
}

/** Alarms do not survive a reboot or an update of the app: arm again, show what was missed. */
class NoticeBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> NoticeRunner.run(context)
    }
  }
}

/** Every 15 minutes: what an alarm missed (a task killer, a changed clock) and a fresh alarm. */
class NoticeCatchUpWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
  override fun doWork(): Result {
    NoticeRunner.run(applicationContext)
    return Result.success()
  }
}
