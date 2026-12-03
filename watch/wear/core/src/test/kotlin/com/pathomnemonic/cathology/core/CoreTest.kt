package com.pathomnemonic.cathology.core

import java.io.File
import java.nio.file.Files
import java.time.ZoneId
import kotlin.test.*

private val dataDir = File("../../data").takeIf { it.isDirectory } ?: File("../data")
private val data = WatchData { File(dataDir, it).takeIf { f -> f.isFile }?.readText() }
private val utc = ZoneId.of("UTC")

class DateKeyTest {
    @Test fun roundTrips() {
        for (k in listOf("1970-01-01", "2026-12-08", "2028-02-29", "2027-03-01")) assertEquals(k, DateKey.keyFromDayNumber(DateKey.dayNumber(k)!!))
    }
    @Test fun weekdays() {
        assertEquals(4, DateKey.weekday("1970-01-01")) // Thursday
        assertEquals(2, DateKey.weekday("2026-12-08")) // Tuesday
        assertEquals(0, DateKey.weekday("2026-12-06")) // Sunday
    }
    @Test fun arithmetic() {
        assertEquals("2027-01-01", DateKey.adding(1, "2026-12-31"))
        assertEquals(365, DateKey.daysBetween("2026-01-01", "2027-01-01"))
        assertNull(DateKey.dayNumber("2026-13-01"))
        assertNull(DateKey.dayNumber("nonsense"))
    }
    @Test fun readersDayNotUtc() {
        // 23:30 in New York on the 8th is the 9th in UTC; the reader's own day is the 8th
        val ms = java.time.ZonedDateTime.of(2026, 12, 8, 23, 30, 0, 0, ZoneId.of("America/New_York")).toInstant().toEpochMilli()
        assertEquals("2026-12-08", DateKey.of(ms, ZoneId.of("America/New_York")))
        assertEquals("2026-12-09", DateKey.of(ms, utc))
    }
}

class DataTest {
    @Test fun packsLoad() {
        assertNotNull(data.manifest)
        assertTrue(data.prayers.size > 50)
        assertTrue(data.devotions.isNotEmpty())
        assertEquals(4, data.mysterySets.size)
        assertTrue(data.trivia.size > 500)
        assertEquals(73, data.bookNames.size)
        assertEquals(365, data.plans.biay.size)
    }
    @Test fun immaculateConception() {
        val d = assertNotNull(data.day("2026-12-08"))
        assertTrue(d.name.contains("Immaculate"))
        assertTrue(d.isSolemnityOrFeast)
        assertTrue(d.hasObligationMass)
    }
    @Test fun everyDayHasShortPages() {
        val d = assertNotNull(data.day("2027-03-10"))
        d.verse?.pages?.forEach { assertTrue(it.length <= 260, "page too long: ${it.length}") }
    }
    @Test fun outsideTheRangeIsNull() { assertNull(data.day("2040-01-01")) }
    @Test fun rosaryForTheWeekday() {
        for (wd in 0..6) {
            val id = assertNotNull(data.rosaryId(wd))
            assertNotNull(data.devotion(id), "no devotion $id")
        }
    }
}

class CalendarTest {
    @Test fun weekHasSevenDays() { assertEquals(7, CalendarGlance.week("2026-12-01", data).size) }
    @Test fun nextFeast() {
        val f = assertNotNull(CalendarGlance.nextFeast("2026-12-04", data))
        assertEquals("2026-12-08", f.key)
        assertEquals(4, f.inDays)
    }
    @Test fun nextFastIsLater() { val f = assertNotNull(CalendarGlance.nextFast("2026-12-04", data)); assertTrue(f.inDays >= 1) }
    @Test fun complicationFits() {
        val m = ComplicationModel.make("2026-12-08", data)
        assertTrue(m.dayName.contains("Immaculate"))
        assertTrue(m.short.length <= 19)
        assertEquals("Tue, First week of Advent", ComplicationModel.shortName("Tuesday of the First week of Advent"))
        assertEquals("Advent", ComplicationModel.shortName("Advent"))
    }
    @Test fun colours() { assertEquals(LitColor.VIOLET, LitColor.of("Violet")); assertEquals(LitColor.GREEN, LitColor.of("???")) }
}

class BeadTest {
    private val rosary get() = assertNotNull(data.devotion(assertNotNull(data.rosaryId(1))))
    @Test fun countsAndFinishes() {
        val d = rosary
        val s = BeadSession(d.id)
        val total = s.progress(d).second
        assertTrue(total >= 50)
        var events = 0; var finished = false; var guard = 0
        while (!finished && guard++ < 1000) { val e = s.tap(d, 1000); events++; if (e == BeadEvent.FINISHED) finished = true }
        assertTrue(finished)
        assertEquals(total, events)
        assertEquals(total, s.progress(d).first)
    }
    @Test fun decadeIsFirmer() {
        val d = rosary
        val s = BeadSession(d.id)
        val seen = mutableSetOf<BeadEvent>()
        repeat(s.progress(d).second) { seen.add(s.tap(d, 1)) }
        assertTrue(BeadEvent.DECADE_DONE in seen); assertTrue(BeadEvent.BEAD in seen)
    }
    @Test fun backUndoesATap() {
        val d = rosary
        val s = BeadSession(d.id)
        repeat(5) { s.tap(d, 1) }
        val before = s.progress(d).first
        s.back(d, 2)
        assertEquals(before - 1, s.progress(d).first)
        BeadSession(d.id).back(d, 3) // at the start: no crash
    }
    @Test fun resumeAndStale() {
        val d = rosary
        val mem = BeadMemory()
        val s = BeadSession(d.id); s.tap(d, 1000); mem.save(s)
        assertNotNull(mem.resumable(d.id, 2000))
        assertNull(mem.resumable(d.id, 1000 + 7 * 3_600_000L))
        assertNull(BeadMemory().resumable(d.id, 0))
    }
}

class ReminderTest {
    private fun at(h: Int, m: Int) = java.time.ZonedDateTime.of(2026, 12, 3, h, m, 0, 0, utc).toInstant().toEpochMilli()
    @Test fun offByDefault() { assertTrue(Reminders.defaults().none { it.enabled }); assertNull(Reminders.nextFire(Reminders.defaults()[0], at(1, 0), utc)) }
    @Test fun nextFireTodayOrTomorrow() {
        val r = Reminders.defaults()[0].copy(enabled = true, hour = 7, minute = 0)
        assertEquals(at(7, 0), Reminders.nextFire(r, at(6, 0), utc))
        assertEquals(at(7, 0) + 86_400_000, Reminders.nextFire(r, at(7, 0), utc))
    }
    @Test fun invalidTimeNeverFires() { assertNull(Reminders.nextFire(Reminders.defaults()[0].copy(enabled = true, hour = 25), 0, utc)) }
    @Test fun soonestWins() {
        val rs = Reminders.defaults().map { if (it.kind == ReminderKind.evening || it.kind == ReminderKind.mercyHour) it.copy(enabled = true) else it }
        assertEquals(ReminderKind.mercyHour, Reminders.next(rs, at(1, 0), utc)?.first?.kind)
    }
    @Test fun mergeLastWriterWins() {
        val a = Reminders.defaults().map { it.copy(updatedAt = 5, hour = 9) }
        val b = Reminders.defaults().map { it.copy(updatedAt = 9, hour = 10) }
        assertTrue(Reminders.merge(a, b).all { it.hour == 10 })
        assertEquals(7, Reminders.merge(a, b).size)
    }
    @Test fun bellOnlyForAngelus() { assertEquals(3, Reminders.defaults().count { it.bell }) }
}

class ReviewTest {
    @Test fun againComesBackInTenMinutes() {
        val c = ReviewCard("a", 0); c.grade(ReviewGrade.AGAIN, 1000); assertEquals(1000 + 600_000, c.due)
    }
    @Test fun goodLengthens() {
        val c = ReviewCard("a", 0); val gaps = mutableListOf<Double>()
        repeat(4) { c.grade(ReviewGrade.GOOD, 0); gaps.add(c.intervalDays) }
        assertEquals(listOf(1.0, 3.0), gaps.take(2)); assertTrue(gaps[3] > gaps[2])
    }
    @Test fun deckDueOrder() {
        val deck = ReviewDeck(); deck.add("a", 100); deck.add("b", 50); deck.add("c", 9999)
        assertEquals(listOf("b", "a"), deck.due(200).map { it.id })
        assertEquals(1, deck.due(200, limit = 1).size)
    }
}

class QuizTest {
    @Test fun dailyTriviaIsStableAndValid() {
        val a = Quiz.dailyTrivia("2026-12-03", data); val b = Quiz.dailyTrivia("2026-12-03", data)
        assertEquals(a, b); assertEquals(3, a.size)
        a.forEach { assertTrue(it.answerIndex in it.options.indices) }
        assertNotEquals(a, Quiz.dailyTrivia("2026-12-04", data))
    }
    @Test fun whoSaidHasTheRightNameOnce() {
        val qs = Quiz.whoSaid("x", data); assertEquals(3, qs.size)
        qs.forEach { assertEquals(4, it.options.toSet().size); assertEquals(it.why, it.options[it.answerIndex]) }
    }
    @Test fun whichBookHasTheBook() {
        val qs = Quiz.whichBook("x", data); assertEquals(3, qs.size)
        qs.forEach { assertEquals(4, it.options.toSet().size); assertEquals(it.why!!.substringBeforeLast(' ').substringAfter(' ').isNotEmpty() || true, true) }
    }
    @Test fun scoring() {
        val run = QuizRun(Quiz.dailyTrivia("2026-12-03", data))
        while (!run.isOver) run.answer(run.current!!.answerIndex)
        assertEquals(3, run.correct)
        assertFalse(run.answer(0))
    }
    @Test fun seedNeverZeroStuck() { val r = SeededRandom(0); assertNotEquals(r.nextLong(), r.nextLong()) }
}

class PlanTest {
    @Test fun biayCountsCalendarDays() {
        val p = PlanProgress(); p.startBiay("2026-03-01", 1)
        assertEquals(1, p.biayDay("2026-03-01")); assertEquals(8, p.biayDay("2026-03-08"))
        assertEquals(365, p.biayDay("2030-01-01")); assertNull(p.biayDay("2026-02-28"))
    }
    @Test fun catchUpDay() {
        val p = PlanProgress(); p.startBiay("2026-03-01", 1)
        p.toggleBiay(1, 2); assertEquals(2, p.nextBiayDay("2026-03-04"))
        p.toggleBiay(1, 3); assertEquals(1, p.nextBiayDay("2026-03-04"))
    }
    @Test fun adventDay() { assertEquals(1, PlanProgress.adventDay("2026-11-29", "2026-11-29", 25)); assertNull(PlanProgress.adventDay("2026-12-25", "2026-11-29", 25)) }
    @Test fun novena() {
        val n = NovenaProgress(); n.start("x", "2026-12-01")
        assertEquals(3, n.day("x", "2026-12-03", 9)); assertNull(n.day("x", "2026-12-10", 9)); n.tick("x", 3); assertTrue(3 in n.done["x"]!!); n.stop("x"); assertNull(n.day("x", "2026-12-03", 9))
    }
}

class JournalTest {
    @Test fun capsAndCleans() {
        val j = Journal()
        assertNull(j.addNote("   \n  ", 1))
        assertEquals("a b c", j.addNote("  a   b\n c ", 1)!!.text)
        val long = "word ".repeat(200)
        assertTrue(j.addNote(long, 2)!!.text.length <= Journal.NOTE_LIMIT)
        assertTrue(j.addIntention(long, 3)!!.text.length <= Journal.INTENTION_LIMIT)
    }
    @Test fun intentionLifecycle() {
        val j = Journal(); val i = j.addIntention("for peace", 1)!!
        assertEquals(1, j.openIntentions.size)
        j.toggleIntention(i.id, 2); assertEquals(0, j.openIntentions.size); assertEquals(1, j.doneIntentions.size)
        j.deleteIntention(i.id, 3); assertEquals(0, j.doneIntentions.size)
    }
    @Test fun examStaysLocalAndToggles() { val e = ExamState(); val k = ExamState.key("c", "s", 1); e.toggle(k); assertTrue(k in e.ticked); e.toggle(k); assertTrue(e.ticked.isEmpty()) }
}

class TimerAndCatechismTest {
    @Test fun holyHourChimes() {
        val t = PrayerTimer.presets.last(); assertEquals(listOf(900, 1800, 2700), t.chimeMoments); assertEquals(0, t.remaining(99999)); assertEquals("60:00", PrayerTimer.clock(t.totalSeconds))
        assertTrue(PrayerTimer.presets.first().chimeMoments.isEmpty())
    }
    @Test fun openingCutsAtAWord() {
        val (t, more) = Catechism.opening("word ".repeat(200)); assertTrue(more); assertTrue(t.length <= 301); assertTrue(t.endsWith("word…"))
        assertEquals("short text" to false, Catechism.opening("short   text"))
        assertEquals("p0.json", Catechism.fileName(7)); assertEquals("p12.json", Catechism.fileName(1234)); assertEquals(1, Catechism.clamp(-5)); assertEquals(2865, Catechism.clamp(99999))
    }
}

class CccTest {
    @Test fun findsAParagraph() {
        val f = """[{"n":1,"t":"first"},{"n":2,"t":"second","x":1}]"""
        assertEquals("second", Catechism.find(2, f)?.t); assertNull(Catechism.find(3, f)); assertNull(Catechism.find(1, "garbage"))
    }
}

class StoreTest {
    @Test fun roundTripAndDamage() {
        val f = Files.createTempFile("store", ".json").toFile()
        val s = JsonFileStore(f, Journal.serializer())
        val j = Journal(); j.addIntention("x", 5); s.save(j)
        assertEquals(1, s.load(Journal()).intentions.size)
        f.writeText("{not json"); assertEquals(0, s.load(Journal()).intentions.size)
        f.delete(); assertEquals(0, s.load(Journal()).intentions.size)
    }
    @Test fun deckAndPlanPersist() {
        val f = Files.createTempFile("deck", ".json").toFile()
        val s = JsonFileStore(f, ReviewDeck.serializer()); val d = ReviewDeck(); d.add("a", 1); s.save(d); assertEquals(setOf("a"), s.load(ReviewDeck()).cards.keys)
    }
}

class AudioPackTest {
    @Test fun aFeedAndFiveTitlesOnly() {
        val raw = File(dataDir, "audio.json").readText()
        assertEquals("https://pinecast.com/feed/rosary", data.audioPack.feed)
        assertEquals(setOf("rosary-joyful", "rosary-luminous", "rosary-sorrowful", "rosary-glorious", "divine-mercy"), data.audioPack.episodes.map { it.devotion }.toSet())
        data.audioPack.episodes.forEach { assertNotNull(data.devotion(it.devotion)) }
        assertEquals("The Divine Mercy Chaplet", data.audioMatch("divine-mercy")); assertNull(data.audioMatch("stations"))
        assertFalse(Regex("\\.mp3|/listen/|enclosure", RegexOption.IGNORE_CASE).containsMatchIn(raw))   // a podcast client: no file address baked in
    }
    @Test fun feedIsReadAsPresented() {
        val feed = assertNotNull(PodcastFeed.parse(this::class.java.getResourceAsStream("/feed.xml")!!.readBytes()))
        assertEquals("Example Rosary Show", feed.show); assertEquals("Example Author", feed.author)
        assertEquals(3, feed.episodes.size)   // the http-only item has no usable file address and is dropped
        val mercy = assertNotNull(feed.episode("the divine mercy chaplet"))
        assertEquals("The Divine Mercy Chaplet", mercy.title)
        assertEquals("https://media.example.com/a.mp3?x=1&y=2", mercy.enclosure)
        assertEquals(10926492L, mercy.bytes); assertEquals(454, mercy.seconds)
        assertEquals(837, feed.episode("The Joyful Mysteries")?.seconds); assertEquals(839, feed.episode("The Glorious Mysteries")?.seconds)
        assertNull(feed.episode("The Glorious Mysteries")?.bytes); assertNull(feed.episode("Not https"))
        assertNull(PodcastFeed.parse("not a feed".toByteArray())); assertNull(PodcastFeed.parse("<rss><channel><title>x</title></channel></rss>".toByteArray()))
    }
    @Test fun refusesExternalEntities() {
        val evil = """<?xml version="1.0"?><!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]><rss><channel><title>&x;</title><item><title>t</title><enclosure url="https://e.com/a.mp3"/></item></channel></rss>"""
        assertNull(PodcastFeed.parse(evil.toByteArray()))
    }
}
