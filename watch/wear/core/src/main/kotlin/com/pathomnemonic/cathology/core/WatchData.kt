package com.pathomnemonic.cathology.core

import kotlinx.serialization.KSerializer
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.MapSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json

/** Loads and holds the data packs. `source` returns a file's text by name (the app's assets on a watch, `watch/data` in tests). */
class WatchData(private val source: (String) -> String?) {
    private val json = Json { ignoreUnknownKeys = true }
    private val dayYears = HashMap<String, Map<String, Day>>()

    private fun <T> read(file: String, s: KSerializer<T>): T? =
        source(file)?.let { runCatching { json.decodeFromString(s, it) }.getOrNull() }

    val manifest: Manifest? by lazy { read("manifest.json", Manifest.serializer()) }

    /** The day for a "YYYY-MM-DD" key, or null outside the dates the packs cover. */
    fun day(key: String): Day? {
        val year = key.take(4)
        val m = dayYears.getOrPut(year) { read("days-$year.json", MapSerializer(String.serializer(), Day.serializer())) ?: emptyMap() }
        return m[key]
    }

    val prayers: List<Prayer> by lazy { read("prayers.json", ListSerializer(Prayer.serializer())) ?: emptyList() }
    private val devotionsPack: DevotionsPack by lazy { read("devotions.json", DevotionsPack.serializer()) ?: DevotionsPack() }
    val devotions: List<Devotion> get() = devotionsPack.devotions
    val mysterySets: List<MysterySet> get() = devotionsPack.mysteries
    val novenas: List<Novena> by lazy { read("novenas.json", ListSerializer(Novena.serializer())) ?: emptyList() }
    val examination: List<ExamLens> by lazy { read("examination.json", ListSerializer(ExamLens.serializer())) ?: emptyList() }
    val trivia: List<TriviaQ> by lazy { read("trivia.json", ListSerializer(TriviaQ.serializer())) ?: emptyList() }
    val saidLines: List<SaidLine> by lazy { read("whosaid.json", ListSerializer(SaidLine.serializer())) ?: emptyList() }
    val memorize: List<MemVerse> by lazy { read("memorize.json", ListSerializer(MemVerse.serializer())) ?: emptyList() }
    val bookNames: List<String> by lazy { read("books.json", ListSerializer(String.serializer())) ?: emptyList() }
    val plans: PlansPack by lazy { read("plans.json", PlansPack.serializer()) ?: PlansPack() }

    val audioPack: AudioPack by lazy { read("audio.json", AudioPack.serializer()) ?: AudioPack() }
    /** The episode title that goes with a devotion (by devotion id), if it has a recording. */
    fun audioMatch(forDevotion: String): String? = audioPack.episodes.firstOrNull { it.devotion == forDevotion }?.match

    fun devotion(id: String): Devotion? = devotions.firstOrNull { it.id == id }

    /** The mysteries of the rosary for a weekday (0 = Sunday). */
    fun mysteries(forWeekday: Int): MysterySet? = mysterySets.firstOrNull { forWeekday in it.days } ?: mysterySets.firstOrNull()

    /** Today's rosary devotion id. */
    fun rosaryId(forWeekday: Int): String? = mysteries(forWeekday)?.let { "rosary-${it.id}" }
}
