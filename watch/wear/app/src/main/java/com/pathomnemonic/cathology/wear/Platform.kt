package com.pathomnemonic.cathology.wear

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.VibrationEffect
import android.os.VibratorManager
import androidx.core.app.NotificationCompat
import androidx.wear.watchface.complications.data.ComplicationData
import androidx.wear.watchface.complications.data.ComplicationText
import androidx.wear.watchface.complications.data.ComplicationType
import androidx.wear.watchface.complications.data.LongTextComplicationData
import androidx.wear.watchface.complications.data.PlainComplicationText
import androidx.wear.watchface.complications.data.ShortTextComplicationData
import androidx.wear.watchface.complications.datasource.ComplicationRequest
import androidx.wear.watchface.complications.datasource.SuspendingComplicationDataSourceService
import com.pathomnemonic.cathology.core.*
import kotlinx.serialization.builtins.ListSerializer
import java.io.File

/** The taps felt on the wrist. Everything goes through here so haptics can be switched off in Settings. */
object Haptics {
    @Volatile var enabled = true
    private var ctxRef: Context? = null
    fun init(ctx: Context) { ctxRef = ctx.applicationContext }
    private fun vibrator() = ctxRef?.getSystemService(VibratorManager::class.java)?.defaultVibrator

    private fun predefined(effect: Int) { if (enabled) vibrator()?.vibrate(VibrationEffect.createPredefined(effect)) }

    fun bead(e: BeadEvent) = when (e) {
        BeadEvent.BEAD -> predefined(VibrationEffect.EFFECT_CLICK)
        BeadEvent.STEP_DONE -> predefined(VibrationEffect.EFFECT_DOUBLE_CLICK)
        BeadEvent.DECADE_DONE, BeadEvent.FINISHED -> predefined(VibrationEffect.EFFECT_HEAVY_CLICK)
    }
    fun tick() = predefined(VibrationEffect.EFFECT_TICK)
    fun click() = predefined(VibrationEffect.EFFECT_CLICK)
    fun heavy() = predefined(VibrationEffect.EFFECT_HEAVY_CLICK)

    /** The Angelus bell: three strokes, three, three, then nine, with a pause between the groups. */
    fun bell() {
        if (!enabled) return
        val t = ArrayList<Long>(); t.add(0)
        for ((gi, g) in listOf(3, 3, 3, 9).withIndex()) {
            for (i in 0 until g) { t.add(140); t.add(if (i == g - 1) (if (gi == 3) 0 else 1500) else 560) }
        }
        vibrator()?.vibrate(VibrationEffect.createWaveform(t.toLongArray(), -1))
    }
}

/** Prayer reminders as notifications. Times are inexact on purpose (no exact-alarm permission); each firing schedules the next. */
object ReminderScheduler {
    const val CHANNEL = "prayer"

    private fun pending(ctx: Context, r: Reminder): PendingIntent =
        PendingIntent.getBroadcast(ctx, r.kind.ordinal, Intent(ctx, ReminderReceiver::class.java).putExtra("kind", r.kind.name), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    fun schedule(ctx: Context, reminders: List<Reminder>) {
        val am = ctx.getSystemService(AlarmManager::class.java)
        for (r in reminders) {
            val pi = pending(ctx, r)
            am.cancel(pi)
            val at = Reminders.nextFire(r, System.currentTimeMillis()) ?: continue
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
        }
    }

    fun load(ctx: Context): List<Reminder> =
        Reminders.merge(Reminders.defaults(), JsonFileStore(File(ctx.filesDir, "reminders.json"), ListSerializer(Reminder.serializer())).load(emptyList()))
}

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        val all = ReminderScheduler.load(ctx)
        val kind = intent.getStringExtra("kind")?.let { k -> ReminderKind.entries.firstOrNull { it.name == k } } ?: return
        val r = all.firstOrNull { it.kind == kind && it.enabled }
        if (r != null) {
            val nm = ctx.getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(NotificationChannel(ReminderScheduler.CHANNEL, "Prayer reminders", NotificationManager.IMPORTANCE_DEFAULT))
            val open = PendingIntent.getActivity(ctx, 0, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
            val n = NotificationCompat.Builder(ctx, ReminderScheduler.CHANNEL)
                .setSmallIcon(R.drawable.ic_cross).setContentTitle(r.title).setContentText("Cathology")
                .setContentIntent(open).setAutoCancel(true).build()
            runCatching { nm.notify(kind.ordinal, n) }   // without the notification permission this is simply dropped
            Haptics.init(ctx); if (r.bell) Haptics.bell()
        }
        ReminderScheduler.schedule(ctx, all)   // the next day
    }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) { ReminderScheduler.schedule(ctx, ReminderScheduler.load(ctx)) }
}

private fun assetData(ctx: Context) = WatchData { name -> runCatching { ctx.assets.open(name).bufferedReader().use { it.readText() } }.getOrNull() }
private fun plain(s: String) = PlainComplicationText.Builder(s).build()
private val supported = setOf(ComplicationType.SHORT_TEXT, ComplicationType.LONG_TEXT)

/** Liturgical day: season (short) or the day's name (long), with the saint of the day as the title. */
class DayComplicationService : SuspendingComplicationDataSourceService() {
    override fun getPreviewData(type: ComplicationType): ComplicationData? = build(type, "Advent", "Tue, First week of Advent", "Saint of the day")

    override suspend fun onComplicationRequest(request: ComplicationRequest): ComplicationData? {
        if (request.complicationType !in supported) return null
        val d = assetData(this); val key = DateKey.of(System.currentTimeMillis())
        val day = d.day(key) ?: return null
        return build(request.complicationType, day.season.replaceFirstChar { it.uppercase() }.take(7), ComplicationModel.shortName(day.name), day.saintOfDay?.name)
    }

    private fun build(type: ComplicationType, season: String, name: String, saint: String?): ComplicationData? = when (type) {
        ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(plain(season), plain(name)).build()
        ComplicationType.LONG_TEXT -> LongTextComplicationData.Builder(plain(name), plain(name)).apply { saint?.let { setTitle(plain(it)) } }.build()
        else -> null
    }
}

/** Next feast: days to go (short) or the feast's name with the days (long). */
class FeastComplicationService : SuspendingComplicationDataSourceService() {
    override fun getPreviewData(type: ComplicationType): ComplicationData? = build(type, "4d", "Immaculate Conception", 4)

    override suspend fun onComplicationRequest(request: ComplicationRequest): ComplicationData? {
        if (request.complicationType !in supported) return null
        val d = assetData(this)
        val f = CalendarGlance.nextFeast(DateKey.of(System.currentTimeMillis()), d) ?: return null
        return build(request.complicationType, "${f.inDays}d", f.day.name, f.inDays)
    }

    private fun build(type: ComplicationType, short: String, name: String, days: Int): ComplicationData? = when (type) {
        ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(plain(short), plain("Next feast: $name")).setTitle(plain("Feast")).build()
        ComplicationType.LONG_TEXT -> LongTextComplicationData.Builder(plain(name), plain("Next feast: $name in $days days")).setTitle(plain(if (days == 1) "Tomorrow" else "In $days days")).build()
        else -> null
    }
}
