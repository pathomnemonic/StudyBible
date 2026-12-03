package com.pathomnemonic.cathology.wear

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.IBinder
import android.os.PowerManager
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.app.NotificationCompat
import com.pathomnemonic.cathology.core.AudioTrack
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/** Downloading and keeping the five recordings (the four Rosary sets and the Divine Mercy Chaplet). Nothing is fetched until the person asks. */
object AudioFiles {
    fun file(ctx: Context, t: AudioTrack) = File(File(ctx.filesDir, "audio").also { it.mkdirs() }, "${t.devotion}.mp3")
    fun has(ctx: Context, t: AudioTrack) = file(ctx, t).let { it.isFile && it.length() > 0 }
    fun sizeMb(ctx: Context, t: AudioTrack): String? = file(ctx, t).takeIf { it.isFile }?.let { "%.1f MB".format(it.length() / 1_048_576.0) }
    fun delete(ctx: Context, t: AudioTrack) { AudioPlayer.stopIf(t.devotion); file(ctx, t).delete() }

    /** Blocking: call off the main thread. Returns null on success, else a message for the person. */
    fun download(ctx: Context, t: AudioTrack): String? {
        if (!t.url.startsWith("https://")) return "Could not download."
        val dest = file(ctx, t); val tmp = File(dest.path + ".part")
        return try {
            val c = URL(t.url).openConnection() as HttpURLConnection
            c.connectTimeout = 15000; c.readTimeout = 30000; c.instanceFollowRedirects = true
            if (c.responseCode != 200) return "Could not download (${c.responseCode})."
            if (c.contentType?.startsWith("audio") != true && c.contentType?.contains("octet") != true) return "Could not download."
            c.inputStream.use { i -> tmp.outputStream().use { o -> i.copyTo(o) } }
            dest.delete(); if (!tmp.renameTo(dest)) return "Could not save the file."
            null
        } catch (e: Exception) { tmp.delete(); "Could not download. Check the connection and try again." }
    }
}

/** What is playing now. The service owns the MediaPlayer; the screens read and drive it through here. */
object AudioPlayer {
    var playingId by mutableStateOf<String?>(null); internal set
    var isPlaying by mutableStateOf(false); internal set
    internal var player: MediaPlayer? = null

    val position: Int get() = (player?.currentPosition ?: 0) / 1000
    fun play(ctx: Context, t: AudioTrack) {
        if (playingId == t.devotion && player != null) { player?.start(); isPlaying = true; return }
        ctx.startForegroundService(Intent(ctx, AudioService::class.java).putExtra("path", AudioFiles.file(ctx, t).path).putExtra("id", t.devotion).putExtra("title", t.title))
    }
    fun pause() { player?.pause(); isPlaying = false }
    fun skip(seconds: Int) { player?.let { it.seekTo((it.currentPosition + seconds * 1000).coerceIn(0, maxOf(0, it.duration - 500))) } }
    fun stop(ctx: Context) { ctx.stopService(Intent(ctx, AudioService::class.java)) }
    fun stopIf(id: String) { if (playingId == id) { player?.stop(); player?.release(); player = null; playingId = null; isPlaying = false } }
}

/** A foreground service, so the recording keeps playing with the screen off. */
class AudioService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val path = intent?.getStringExtra("path"); val id = intent?.getStringExtra("id"); val title = intent?.getStringExtra("title") ?: "Cathology"
        if (path == null || id == null) { stopSelf(); return START_NOT_STICKY }
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel("audio", "Listening", NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val n: Notification = NotificationCompat.Builder(this, "audio").setSmallIcon(R.drawable.ic_cross).setContentTitle(title).setContentText("Cathology")
            .setContentIntent(open).setOngoing(true).setCategory(NotificationCompat.CATEGORY_TRANSPORT).build()
        startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        AudioPlayer.player?.release()
        val p = MediaPlayer()
        try {
            p.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            p.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK)
            p.setDataSource(path); p.prepare(); p.start()
            p.setOnCompletionListener { stopSelf() }
            AudioPlayer.player = p; AudioPlayer.playingId = id; AudioPlayer.isPlaying = true
        } catch (e: Exception) { p.release(); stopSelf() }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        AudioPlayer.player?.release(); AudioPlayer.player = null; AudioPlayer.playingId = null; AudioPlayer.isPlaying = false
        super.onDestroy()
    }
}
