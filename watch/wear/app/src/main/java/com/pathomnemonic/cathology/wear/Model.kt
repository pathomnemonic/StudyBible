package com.pathomnemonic.cathology.wear

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.pathomnemonic.cathology.core.*
import kotlinx.serialization.builtins.ListSerializer
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/** Everything the screens read and change. Small objects are mutated in place and saved by `commit`; screens call `observe()` so they redraw. */
class AppModel(private val ctx: Context) {
    val data = WatchData { name -> runCatching { ctx.assets.open(name).bufferedReader().use { it.readText() } }.getOrNull() }

    private val prefs = ctx.getSharedPreferences("cathology", Context.MODE_PRIVATE)
    private val reminderStore = JsonFileStore(File(ctx.filesDir, "reminders.json"), ListSerializer(Reminder.serializer()))
    private val beadStore = JsonFileStore(File(ctx.filesDir, "beads.json"), BeadMemory.serializer())
    private val deckStore = JsonFileStore(File(ctx.filesDir, "deck.json"), ReviewDeck.serializer())
    private val planStore = JsonFileStore(File(ctx.filesDir, "plan.json"), PlanProgress.serializer())
    private val novenaStore = JsonFileStore(File(ctx.filesDir, "novena.json"), NovenaProgress.serializer())
    private val journalStore = JsonFileStore(File(ctx.filesDir, "journal.json"), Journal.serializer())
    // the examination of conscience stays on the watch: it is saved here and nowhere else
    private val examStore = JsonFileStore(File(ctx.filesDir, "exam.json"), ExamState.serializer())

    var reminders: List<Reminder> = Reminders.merge(Reminders.defaults(), reminderStore.load(emptyList())); private set
    val beads = beadStore.load(BeadMemory())
    val deck = deckStore.load(ReviewDeck())
    val plan = planStore.load(PlanProgress())
    val novena = novenaStore.load(NovenaProgress())
    val journal = journalStore.load(Journal())
    val exam = examStore.load(ExamState())

    private var tick by mutableIntStateOf(0)
    /** Read in a screen so it redraws when `commit` runs. */
    fun observe(): Int = tick

    var haptics by mutableStateOf(prefs.getBoolean("haptics", true))
    var seasonColor by mutableStateOf(prefs.getBoolean("seasonColor", true))
    var rosaryText by mutableStateOf(prefs.getBoolean("rosaryText", false))

    fun updateHaptics(v: Boolean) { haptics = v; Haptics.enabled = v; prefs.edit().putBoolean("haptics", v).apply() }
    fun updateSeasonColor(v: Boolean) { seasonColor = v; prefs.edit().putBoolean("seasonColor", v).apply() }
    fun updateRosaryText(v: Boolean) { rosaryText = v; prefs.edit().putBoolean("rosaryText", v).apply() }

    init { Haptics.enabled = haptics }

    fun now() = System.currentTimeMillis()
    fun todayKey() = DateKey.of(now())
    fun today(): Day? = data.day(todayKey())

    fun commit() {
        beadStore.save(beads); deckStore.save(deck); planStore.save(plan); novenaStore.save(novena); journalStore.save(journal); examStore.save(exam)
        tick++
    }

    fun setReminder(r: Reminder) {
        val stamped = r.copy(updatedAt = now())
        reminders = Reminders.merge(reminders, listOf(stamped))
        reminderStore.save(reminders)
        ReminderScheduler.schedule(ctx, reminders)
        tick++
    }

    /** The first Sunday of Advent on or before today (within 60 days), for the Advent walk. */
    fun adventStart(): String? {
        val today = todayKey()
        for (i in 0..60) {
            val k = DateKey.adding(-i, today) ?: continue
            if (data.day(k)?.name?.startsWith("First Sunday of Advent") == true) return k
        }
        return null
    }

    /** A Catechism paragraph: from the file kept on the watch, else fetched from the app's site and kept. Returns null if offline and not kept. */
    fun catechism(n: Int): CccParagraph? {
        val dir = File(ctx.filesDir, "ccc").also { it.mkdirs() }
        val f = File(dir, Catechism.fileName(n))
        f.takeIf { it.isFile }?.readText()?.let { Catechism.find(n, it)?.let { p -> return p } }
        return runCatching {
            val c = URL(Catechism.remoteUrl(n)).openConnection() as HttpURLConnection
            c.connectTimeout = 8000; c.readTimeout = 8000
            val text = c.inputStream.bufferedReader().use { it.readText() }
            Catechism.find(n, text)?.also { f.writeText(text) }
        }.getOrNull()
    }
}
