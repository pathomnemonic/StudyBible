package com.pathomnemonic.cathology.core

import kotlinx.serialization.Serializable
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.random.Random

enum class ReviewGrade { AGAIN, GOOD }

/** One verse in the review deck. A small spaced-repetition scheduler: Again brings the card back in ten minutes; Good lengthens the gap. */
@Serializable
data class ReviewCard(val id: String, var due: Long, var intervalDays: Double = 0.0, var ease: Double = 2.3, var reps: Int = 0, var updatedAt: Long = 0) {
    fun grade(g: ReviewGrade, now: Long) {
        updatedAt = now
        when (g) {
            ReviewGrade.AGAIN -> { reps = 0; intervalDays = 0.0; ease = max(1.3, ease - 0.2); due = now + 10 * 60_000L }
            ReviewGrade.GOOD -> {
                reps += 1
                val next = when (reps) { 1 -> 1.0; 2 -> 3.0; else -> max(1.0, (intervalDays * ease).roundToInt().toDouble()) }
                intervalDays = next
                due = now + (next * 86_400_000L).toLong()
            }
        }
    }
}

@Serializable
data class ReviewDeck(val cards: MutableMap<String, ReviewCard> = mutableMapOf()) {
    /** A new verse joins the deck, due now. */
    fun add(id: String, now: Long) { if (id !in cards) cards[id] = ReviewCard(id, now) }

    /** The cards due now, most overdue first; `limit` of them (a sitting is three or four cards). */
    fun due(now: Long, limit: Int = 4): List<ReviewCard> = cards.values.filter { it.due <= now }.sortedBy { it.due }.take(limit)

    fun grade(id: String, g: ReviewGrade, now: Long) { cards[id]?.grade(g, now) }
}

/** A small seeded random source, so a day's quiz is the same every time it is opened. */
class SeededRandom(seed: Long) : Random() {
    private var state: Long = if (seed == 0L) -7046029254386353131L else seed
    override fun nextBits(bitCount: Int): Int = (nextLong() ushr (64 - bitCount)).toInt()
    override fun nextLong(): Long {   // splitmix64
        state += -7046029254386353131L
        var z = state
        z = (z xor (z ushr 30)) * -4658895280553007687L
        z = (z xor (z ushr 27)) * -7723592293110705685L
        return z xor (z ushr 31)
    }
    companion object {
        /** A stable seed from a text such as a date key and a game name. */
        fun seed(text: String): Long {
            var h = -3750763034362895579L
            for (b in text.toByteArray(Charsets.UTF_8)) { h = h xor (b.toLong() and 0xFF); h *= 1099511628211L }
            return h
        }
    }
}

data class QuizQuestion(val id: String, val prompt: String, val options: List<String>, val answerIndex: Int, val why: String?)

object Quiz {
    /** Three trivia questions for a day, the same for everyone that day. Easier ones first. */
    fun dailyTrivia(on: String, data: WatchData, count: Int = 3): List<QuizQuestion> {
        val rng = SeededRandom(SeededRandom.seed("trivia-$on"))
        return data.trivia.shuffled(rng).take(count).sortedBy { it.d }.map { QuizQuestion(it.id, it.q, it.o, it.a, it.why) }
    }

    /** Who Said It: a verified saint line and four names, one of them right. */
    fun whoSaid(seed: String, data: WatchData, count: Int = 3): List<QuizQuestion> {
        val rng = SeededRandom(SeededRandom.seed("said-$seed"))
        val lines = data.saidLines
        val names = lines.map { it.who }.toSet().sorted()
        if (lines.isEmpty() || names.size < 4) return emptyList()
        return lines.shuffled(rng).take(count).map { line ->
            val options = (names.filter { it != line.who }.shuffled(rng).take(3) + line.who).shuffled(rng)
            QuizQuestion(line.id, "“${line.text}”", options, options.indexOf(line.who), line.who)
        }
    }

    /** Which Book: a short verse and four books. */
    fun whichBook(seed: String, data: WatchData, count: Int = 3): List<QuizQuestion> {
        val rng = SeededRandom(SeededRandom.seed("book-$seed"))
        val books = data.bookNames
        if (books.size < 4) return emptyList()
        return data.memorize.shuffled(rng).take(count).map { v ->
            val options = (books.filter { it != v.book }.shuffled(rng).take(3) + v.book).shuffled(rng)
            QuizQuestion(v.id, v.pages.joinToString(" "), options, options.indexOf(v.book), v.label)
        }
    }
}

/** Keeps score through a short quiz. */
class QuizRun(val questions: List<QuizQuestion>) {
    var index = 0; private set
    var correct = 0; private set
    val current: QuizQuestion? get() = questions.getOrNull(index)
    val isOver: Boolean get() = index >= questions.size

    /** Answer the current question; returns whether it was right. */
    fun answer(option: Int): Boolean {
        val q = current ?: return false
        val right = option == q.answerIndex
        if (right) correct += 1
        index += 1
        return right
    }
}

/** Catechism paragraphs are fetched from the app's own site (a hundred paragraphs to a file) and kept; only the opening is shown on the wrist. */
@Serializable data class CccParagraph(val n: Int, val t: String)

object Catechism {
    const val BASE = "https://pathomnemonic.github.io/StudyBible/"
    const val MAX_PARAGRAPH = 2865
    fun fileName(n: Int) = "p${n / 100}.json"
    fun remoteUrl(n: Int) = "${BASE}data/ccc/${fileName(n)}"
    fun clamp(n: Int) = n.coerceIn(1, MAX_PARAGRAPH)

    /** Finds paragraph `n` in the text of one of the site's hundred-paragraph files. */
    fun find(n: Int, fileText: String): CccParagraph? =
        runCatching { kotlinx.serialization.json.Json { ignoreUnknownKeys = true }.decodeFromString(kotlinx.serialization.builtins.ListSerializer(CccParagraph.serializer()), fileText) }.getOrNull()?.firstOrNull { it.n == n }

    /** The opening of a paragraph for the wrist, cut at a word, with whether more remains. */
    fun opening(text: String, limit: Int = 300): Pair<String, Boolean> {
        val t = text.split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ")
        if (t.length <= limit) return t to false
        val cut = t.take(limit)
        val end = cut.lastIndexOf(' ').let { if (it < 0) cut.length else it }
        return cut.substring(0, end) + "…" to true
    }
}
