import XCTest
@testable import WatchCore

private let dataURL: URL = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("data")
private func data() -> WatchData { WatchData(directory: dataURL) }
private func utc(_ y: Int, _ m: Int, _ d: Int, _ h: Int = 12, _ min: Int = 0) -> Date {
    var c = DateComponents(); c.year = y; c.month = m; c.day = d; c.hour = h; c.minute = min
    var cal = Calendar(identifier: .gregorian); cal.timeZone = TimeZone(identifier: "UTC")!
    return cal.date(from: c)!
}
private var utcCal: Calendar { var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "UTC")!; return c }

final class DateKeyTests: XCTestCase {
    func testDayNumbersAndWeekdays() {
        XCTAssertEqual(DateKey.dayNumber("1970-01-01"), 0)
        XCTAssertEqual(DateKey.dayNumber("2026-12-25"), 20812)
        XCTAssertEqual(DateKey.key(fromDayNumber: 20812), "2026-12-25")
        XCTAssertEqual(DateKey.weekday("2026-12-25"), 5)   // a Friday
        XCTAssertEqual(DateKey.weekday("2026-11-29"), 0)   // First Sunday of Advent
        XCTAssertEqual(DateKey.weekday("1970-01-01"), 4)
    }
    func testArithmeticCrossesMonthsAndLeapDays() {
        XCTAssertEqual(DateKey.adding(1, to: "2027-02-28"), "2027-03-01")
        XCTAssertEqual(DateKey.adding(1, to: "2028-02-28"), "2028-02-29")
        XCTAssertEqual(DateKey.daysBetween("2026-03-07", "2026-03-09"), 2)   // across a US daylight saving change: whole days
        XCTAssertNil(DateKey.dayNumber("2026-13-01"))
        XCTAssertNil(DateKey.dayNumber("nonsense"))
    }
    func testStringUsesTheReadersOwnCalendarDay() {
        var cal = Calendar(identifier: .gregorian); cal.timeZone = TimeZone(identifier: "America/Phoenix")!
        // 02:00 UTC on the 2nd is still the 1st in Arizona
        XCTAssertEqual(DateKey.string(utc(2026, 12, 2, 2), calendar: cal), "2026-12-01")
        XCTAssertEqual(DateKey.string(utc(2026, 12, 2, 2), calendar: utcCal), "2026-12-02")
    }
}

final class DataTests: XCTestCase {
    func testLoadsTheDayAndItsParts() throws {
        let d = data()
        XCTAssertEqual(d.manifest?.from, "2026-12-01")
        let day = try XCTUnwrap(d.day("2026-12-08"))
        XCTAssertTrue(day.name.contains("Immaculate Conception"))
        XCTAssertEqual(day.liturgicalColor, .white)
        XCTAssertTrue(day.isSolemnityOrFeast)
        XCTAssertTrue(day.verse?.label.contains("Douay-Rheims") ?? false)
        XCTAssertEqual(day.readings?.gospel, "Luke 1:26-38")
        XCTAssertNil(d.day("2030-01-01"))
    }
    func testOnlyVerifiedSaintLinesAreEverPresent() {
        let d = data()
        XCTAssertNotNil(d.day("2027-02-12")?.saint)   // Lent: covered
        XCTAssertNil(d.day("2027-01-20")?.saint)      // ordinary time: none verified, so none shown
    }
    func testPacksLoad() {
        let d = data()
        XCTAssertGreaterThan(d.prayers.count, 30)
        XCTAssertGreaterThan(d.trivia.count, 500)
        XCTAssertGreaterThan(d.saidLines.count, 100)
        XCTAssertGreaterThan(d.memorize.count, 30)
        XCTAssertEqual(d.plans.biay.count, 365)
        XCTAssertGreaterThan(d.novenas.count, 5)
        XCTAssertGreaterThan(d.examination.count, 3)
        XCTAssertEqual(d.mysterySets.count, 4)
        XCTAssertNotNil(d.devotion("stations"))
        XCTAssertEqual(d.devotion("stations")?.steps.count, 16)
        for t in d.trivia { XCTAssertEqual(t.o.count, 4); XCTAssertTrue((0..<4).contains(t.a)) }
    }
    func testMissingFolderGivesEmptyPacksNotACrash() {
        let d = WatchData(directory: URL(fileURLWithPath: "/nonexistent"))
        XCTAssertTrue(d.prayers.isEmpty)
        XCTAssertNil(d.day("2026-12-01"))
        XCTAssertTrue(Quiz.whoSaid(seed: "x", data: d).isEmpty)
    }
    func testTodaysMysteriesForEveryWeekday() {
        let d = data()
        for w in 0...6 { XCTAssertNotNil(d.mysteries(forWeekday: w)); XCTAssertNotNil(RosaryDay.devotionId(forWeekday: w, data: d)) }
        XCTAssertEqual(d.mysteries(forWeekday: 0)?.id, "glorious")
        XCTAssertEqual(d.mysteries(forWeekday: 2)?.id, "sorrowful")
    }
}

final class BeadTests: XCTestCase {
    func testTheRosaryWalksToTheEndWithDecadeEvents() throws {
        let d = data()
        let r = try XCTUnwrap(d.devotion("rosary-joyful"))
        var s = BeadSession(devotionId: r.id)
        var decades = 0, beads = 0, finished = false
        var guardRail = 0
        while !s.isFinished(r), guardRail < 1000 {
            switch s.tap(r) { case .decadeDone: decades += 1; case .bead: beads += 1; case .finished: finished = true; default: break }
            guardRail += 1
        }
        XCTAssertTrue(finished)
        XCTAssertEqual(decades, 5)
        XCTAssertTrue(s.isFinished(r))
        let p = s.progress(r)
        XCTAssertEqual(p.done, p.total)
        XCTAssertEqual(s.tap(r), .finished)   // a stray tap at the end changes nothing
    }
    func testBackStepsOverTheStartOfAStep() throws {
        let r = try XCTUnwrap(data().devotion("rosary-joyful"))
        var s = BeadSession(devotionId: r.id)
        for _ in 0..<7 { s.tap(r) }
        let before = s
        s.tap(r); s.back(r)
        XCTAssertEqual(s.stepIndex, before.stepIndex); XCTAssertEqual(s.tapsInStep, before.tapsInStep)
        var fresh = BeadSession(devotionId: r.id); fresh.back(r)
        XCTAssertEqual(fresh.stepIndex, 0); XCTAssertEqual(fresh.tapsInStep, 0)
    }
    func testResumeOffersARecentUnfinishedPlaceOnly() throws {
        let r = try XCTUnwrap(data().devotion("rosary-joyful"))
        var mem = BeadMemory()
        let t0 = utc(2026, 12, 3, 8)
        XCTAssertNil(mem.resumable(r.id, now: t0))
        var s = BeadSession(devotionId: r.id, updatedAt: t0)
        s.tap(r, now: t0); mem.save(s)
        XCTAssertNotNil(mem.resumable(r.id, now: t0.addingTimeInterval(3600)))
        XCTAssertNil(mem.resumable(r.id, now: t0.addingTimeInterval(7 * 3600)))
    }
    func testChapletCountsEveryBead() throws {
        let mercy = try XCTUnwrap(data().devotion("divine-mercy"))
        var s = BeadSession(devotionId: mercy.id)
        var taps = 0
        while !s.isFinished(mercy) && taps < 2000 { s.tap(mercy); taps += 1 }
        XCTAssertEqual(taps, s.progress(mercy).total)
    }
}

final class ReminderTests: XCTestCase {
    func testAnInvalidOrDisabledReminderNeverFires() {
        let now = utc(2026, 12, 3, 8)
        XCTAssertNil(Reminders.nextFire(Reminder(kind: .morning, title: "m", hour: 99, minute: 0, enabled: true), after: now, calendar: utcCal))
        XCTAssertNil(Reminders.nextFire(Reminder(kind: .morning, title: "m", hour: 7, minute: -1, enabled: true), after: now, calendar: utcCal))
        XCTAssertNil(Reminders.nextFire(Reminder(kind: .morning, title: "m", hour: 7, minute: 0, enabled: false), after: now, calendar: utcCal))
    }
    func testNextFireIsTodayIfStillAheadElseTomorrow() throws {
        let now = utc(2026, 12, 3, 8)
        let a = try XCTUnwrap(Reminders.nextFire(Reminder(kind: .angelusNoon, title: "a", hour: 12, minute: 0, enabled: true), after: now, calendar: utcCal))
        XCTAssertEqual(DateKey.string(a, calendar: utcCal), "2026-12-03")
        let b = try XCTUnwrap(Reminders.nextFire(Reminder(kind: .morning, title: "m", hour: 7, minute: 0, enabled: true), after: now, calendar: utcCal))
        XCTAssertEqual(DateKey.string(b, calendar: utcCal), "2026-12-04")
    }
    func testNextOfSeveralAndMergeByLastChange() throws {
        var rs = Reminders.defaults()
        XCTAssertNil(Reminders.next(rs, after: utc(2026, 12, 3, 8), calendar: utcCal))   // all off by default
        for i in rs.indices where rs[i].kind == .mercyHour || rs[i].kind == .evening { rs[i].enabled = true }
        let n = try XCTUnwrap(Reminders.next(rs, after: utc(2026, 12, 3, 8), calendar: utcCal))
        XCTAssertEqual(n.0.kind, .mercyHour)
        var phone = Reminders.defaults()
        var watch = Reminders.defaults()
        watch[0].enabled = true; watch[0].updatedAt = Date(timeIntervalSince1970: 100)
        phone[0].hour = 6; phone[0].updatedAt = Date(timeIntervalSince1970: 200)
        let merged = Reminders.merge(watch, phone)
        XCTAssertEqual(merged.first(where: { $0.kind == .morning })?.hour, 6)
        XCTAssertEqual(merged.count, ReminderKind.allCases.count)
    }
}

final class ReviewTests: XCTestCase {
    func testAgainReturnsInTenMinutesGoodLengthensTheGap() {
        let t = utc(2026, 12, 3, 8)
        var c = ReviewCard(id: "JHN.3.16", due: t)
        c.grade(.good, now: t); XCTAssertEqual(c.intervalDays, 1)
        c.grade(.good, now: t); XCTAssertEqual(c.intervalDays, 3)
        c.grade(.good, now: t); XCTAssertGreaterThan(c.intervalDays, 3)
        c.grade(.again, now: t)
        XCTAssertEqual(c.due.timeIntervalSince(t), 600)
        XCTAssertEqual(c.reps, 0)
    }
    func testASittingIsThreeOrFourCardsMostOverdueFirst() {
        let t = utc(2026, 12, 3, 8)
        var deck = ReviewDeck()
        for i in 0..<10 { deck.add("v\(i)", now: t.addingTimeInterval(Double(-i * 60))) }
        let due = deck.due(now: t)
        XCTAssertEqual(due.count, 4)
        XCTAssertEqual(due.first?.id, "v9")
        deck.grade("v9", .good, now: t)
        XCTAssertFalse(deck.due(now: t).contains { $0.id == "v9" })
    }
    func testMergeKeepsTheLaterGrade() {
        let t = utc(2026, 12, 3, 8)
        var a = ReviewDeck(); a.add("x", now: t); a.grade("x", .good, now: t.addingTimeInterval(10))
        var b = ReviewDeck(); b.add("x", now: t); b.grade("x", .again, now: t.addingTimeInterval(99))
        a.merge(b)
        XCTAssertEqual(a.cards["x"]?.reps, 0)
    }
}

final class QuizTests: XCTestCase {
    func testTheDaysTriviaIsTheSameEveryTimeAndWellFormed() {
        let d = data()
        let a = Quiz.dailyTrivia(on: "2026-12-03", data: d), b = Quiz.dailyTrivia(on: "2026-12-03", data: d)
        XCTAssertEqual(a, b); XCTAssertEqual(a.count, 3)
        XCTAssertNotEqual(a, Quiz.dailyTrivia(on: "2026-12-04", data: d))
        for q in a { XCTAssertEqual(q.options.count, 4); XCTAssertTrue(q.options.indices.contains(q.answerIndex)) }
    }
    func testWhoSaidAndWhichBookHaveOneRightOptionAmongDistinctOnes() {
        let d = data()
        for qs in [Quiz.whoSaid(seed: "s", data: d), Quiz.whichBook(seed: "s", data: d)] {
            XCTAssertEqual(qs.count, 3)
            for q in qs { XCTAssertEqual(Set(q.options).count, 4); XCTAssertTrue(q.options.indices.contains(q.answerIndex)) }
        }
        // the right name is really the speaker
        let lines = Dictionary(d.saidLines.map { ("“\($0.text)”", $0.who) }, uniquingKeysWith: { a, _ in a })
        XCTAssertEqual(Set(d.saidLines.map { $0.text }).count, d.saidLines.count)   // no line is kept twice
        for q in Quiz.whoSaid(seed: "z", data: d) { XCTAssertEqual(q.options[q.answerIndex], lines[q.prompt]) }
    }
    func testScoring() {
        var run = QuizRun([QuizQuestion(id: "1", prompt: "a", options: ["x", "y", "z", "w"], answerIndex: 2, why: nil), QuizQuestion(id: "2", prompt: "b", options: ["x", "y", "z", "w"], answerIndex: 0, why: nil)])
        XCTAssertTrue(run.answer(2)); XCTAssertFalse(run.answer(3))
        XCTAssertTrue(run.isOver); XCTAssertEqual(run.correct, 1)
        XCTAssertFalse(run.answer(0))   // nothing left to answer
    }
}

final class PlanTests: XCTestCase {
    func testBiayDayCountsCalendarDaysAndCatchesUp() {
        var p = PlanProgress()
        XCTAssertNil(p.biayDay(on: "2026-12-03"))
        p.startBiay(on: "2026-12-01")
        XCTAssertEqual(p.biayDay(on: "2026-12-01"), 1)
        XCTAssertEqual(p.biayDay(on: "2026-12-03"), 3)
        XCTAssertEqual(p.nextBiayDay(on: "2026-12-03"), 1)
        p.toggleBiay(1); p.toggleBiay(2)
        XCTAssertEqual(p.nextBiayDay(on: "2026-12-03"), 3)
        p.toggleBiay(2)
        XCTAssertEqual(p.nextBiayDay(on: "2026-12-03"), 2)
        XCTAssertEqual(p.biayDay(on: "2028-12-01"), 365)   // capped
    }
    func testAdventDayAndNovenaDay() {
        XCTAssertEqual(PlanProgress.adventDay(on: "2026-11-29", adventStart: "2026-11-29", length: 24), 1)
        XCTAssertEqual(PlanProgress.adventDay(on: "2026-12-22", adventStart: "2026-11-29", length: 24), 24)
        XCTAssertNil(PlanProgress.adventDay(on: "2026-12-23", adventStart: "2026-11-29", length: 24))
        var n = NovenaProgress()
        n.start("holy-spirit", on: "2027-05-07")
        XCTAssertEqual(n.day(of: "holy-spirit", on: "2027-05-09", length: 9), 3)
        XCTAssertNil(n.day(of: "holy-spirit", on: "2027-05-16", length: 9))
    }
}

final class JournalTests: XCTestCase {
    func testIntentionsAndNotesAreCleanedAndCapped() {
        var j = Journal()
        XCTAssertNil(j.addIntention("   "))
        let i = j.addIntention("  for  my   mother  ")
        XCTAssertEqual(i?.text, "for my mother")
        let long = String(repeating: "word ", count: 200)
        XCTAssertLessThanOrEqual(j.addNote(long)?.text.count ?? 999, Journal.noteLimit)
        j.toggleIntention(i!.id)
        XCTAssertTrue(j.openIntentions.isEmpty); XCTAssertEqual(j.doneIntentions.count, 1)
        j.deleteIntention(i!.id)
        XCTAssertTrue(j.doneIntentions.isEmpty)
    }
    func testMergeKeepsTheLaterChangeAndADeletion() {
        let t = Date(timeIntervalSince1970: 1000)
        var watch = Journal(); let i = watch.addIntention("peace", now: t)!
        var phone = watch
        phone.toggleIntention(i.id, now: t.addingTimeInterval(10))
        watch.deleteIntention(i.id, now: t.addingTimeInterval(20))
        phone.merge(watch)
        XCTAssertTrue(phone.openIntentions.isEmpty && phone.doneIntentions.isEmpty)
        watch.merge(phone)
        XCTAssertEqual(watch.intentions.count, 1)
    }
    func testExaminationIsLocalAndToggles() {
        var e = ExamState()
        let k = ExamState.key(lens: "commandments", section: "c1", index: 0)
        e.toggle(k); XCTAssertTrue(e.ticked.contains(k))
        e.toggle(k); XCTAssertTrue(e.ticked.isEmpty)
    }
}

final class SyncTests: XCTestCase {
    func testWireStateRoundTripsAndMerges() throws {
        var w = WireState()
        w.plan.startBiay(on: "2026-12-01", now: Date(timeIntervalSince1970: 50))
        w.journal.addIntention("x", now: Date(timeIntervalSince1970: 60))
        let text = try XCTUnwrap(w.encoded())
        let back = try XCTUnwrap(WireState.decode(text))
        XCTAssertEqual(back, w)
        XCTAssertNil(WireState.decode("not json"))
        XCTAssertNil(WireState.decode(text.replacingOccurrences(of: "\"v\":1", with: "\"v\":2")))
        var other = WireState(); other.plan.startBiay(on: "2027-01-01", now: Date(timeIntervalSince1970: 90))
        w.merge(other)
        XCTAssertEqual(w.plan.biayStart, "2027-01-01")
        XCTAssertEqual(w.journal.intentions.count, 1)
    }
    func testFileStoreSavesAndLoads() {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("watchcore-\(UUID().uuidString)")
        let store = JSONFileStore<Journal>(directory: dir, name: "j.json")
        XCTAssertTrue(store.load(default: Journal()).intentions.isEmpty)
        var j = Journal(); j.addIntention("a")
        store.save(j)
        XCTAssertEqual(store.load(default: Journal()).intentions.first?.text, "a")
    }
}

final class CalendarAndHandoffTests: XCTestCase {
    func testWeekNextFeastAndComplication() throws {
        let d = data()
        let week = CalendarGlance.week(from: "2026-12-03", data: d)
        XCTAssertEqual(week.count, 7)
        let f = try XCTUnwrap(CalendarGlance.nextFeast(after: "2026-12-03", data: d))
        XCTAssertEqual(f.key, "2026-12-08")
        XCTAssertEqual(f.inDays, 5)
        XCTAssertNotNil(CalendarGlance.nextFast(after: "2026-12-03", data: d))
        let c = ComplicationModel.make(on: "2026-12-08", data: d)
        XCTAssertEqual(c.color, .white)
        XCTAssertEqual(c.nextFeastName, "Our Lady of Guadalupe")
        XCTAssertEqual(c.nextFeastInDays, 4)
        XCTAssertEqual(ComplicationModel.shortName("Tuesday of the First week of Advent"), "Tue, First week of Advent")
        XCTAssertEqual(ComplicationModel.shortName("Advent"), "Advent")
    }
    func testHandoffAddressesAndCatechismOpening() {
        XCTAssertEqual(Handoff.readings("2026-12-06").absoluteString, "https://pathomnemonic.github.io/StudyBible/#/pray/readings/2026-12-06")
        XCTAssertEqual(Handoff.catechism(2849).absoluteString, "https://pathomnemonic.github.io/StudyBible/#/study/catechism/2849")
        XCTAssertEqual(CatechismLookup.fileName(for: 2849), "p28.json")
        XCTAssertEqual(CatechismLookup.clamp(0), 1); XCTAssertEqual(CatechismLookup.clamp(9999), 2865)
        let o = CatechismLookup.opening(String(repeating: "grace ", count: 100), limit: 50)
        XCTAssertTrue(o.more); XCTAssertLessThanOrEqual(o.text.count, 52)
        XCTAssertFalse(CatechismLookup.opening("short").more)
        let json = "[{\"n\":300,\"t\":\"a\",\"fn\":[]},{\"n\":301,\"t\":\"b\",\"fn\":[]}]".data(using: .utf8)!
        XCTAssertEqual(CatechismLookup.find(301, in: json)?.t, "b")
        XCTAssertNil(CatechismLookup.find(302, in: json))
    }
    func testTimers() {
        let hh = PrayerTimer.presets.last!
        XCTAssertEqual(hh.chimeMoments, [900, 1800, 2700])
        XCTAssertEqual(hh.remaining(elapsed: 3000), 600)
        XCTAssertEqual(hh.remaining(elapsed: 99999), 0)
        XCTAssertEqual(PrayerTimer.clock(605), "10:05")
    }

    func testAudioPackIsAFeedAndFiveTitlesOnly() throws {
        let data = data()
        let pack = data.audioPack
        XCTAssertEqual(pack.feed, "https://pinecast.com/feed/rosary")
        XCTAssertEqual(Set(pack.episodes.map { $0.devotion }), ["rosary-joyful", "rosary-luminous", "rosary-sorrowful", "rosary-glorious", "divine-mercy"])
        for e in pack.episodes { XCTAssertNotNil(data.devotion(e.devotion)) }
        XCTAssertEqual(data.audioMatch(for: "divine-mercy"), "The Divine Mercy Chaplet")
        XCTAssertNil(data.audioMatch(for: "stations"))
    }

    func testFeedParsingReadsTitlesAndEnclosuresAsPresented() throws {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures/feed.xml")
        let feed = try XCTUnwrap(PodcastFeed.parse(try Data(contentsOf: url)))
        XCTAssertEqual(feed.show, "Example Rosary Show")
        XCTAssertEqual(feed.author, "Example Author")
        XCTAssertEqual(feed.episodes.count, 3)                       // the http-only item has no usable file address and is dropped
        let mercy = try XCTUnwrap(feed.episode(titled: "the divine mercy chaplet"))
        XCTAssertEqual(mercy.title, "The Divine Mercy Chaplet")      // the feed's own wording
        XCTAssertEqual(mercy.enclosure.absoluteString, "https://media.example.com/a.mp3?x=1&y=2")
        XCTAssertEqual(mercy.bytes, 10926492); XCTAssertEqual(mercy.seconds, 454)
        XCTAssertEqual(feed.episode(titled: "The Joyful Mysteries")?.seconds, 837)
        XCTAssertEqual(feed.episode(titled: "The Glorious Mysteries")?.seconds, 839)
        XCTAssertNil(feed.episode(titled: "The Glorious Mysteries")?.bytes)
        XCTAssertNil(feed.episode(titled: "Not https"))
        XCTAssertNil(PodcastFeed.parse(Data("not a feed".utf8)))
        XCTAssertNil(PodcastFeed.parse(Data("<rss><channel><title>x</title></channel></rss>".utf8)))
    }

    func testNowPlayingCountsOnAndDecodes() throws {
        let json = #"{"v":1,"title":"The Joyful Mysteries","album":"The Holy Rosary","playing":true,"position":60,"duration":837,"rate":1.5,"at":1000,"fwd":30,"back":15}"#
        let n = try XCTUnwrap(NowPlaying.decode(json))
        XCTAssertEqual(n.position(at: 1000), 60)
        XCTAssertEqual(n.position(at: 1010), 75)
        XCTAssertEqual(n.position(at: 999), 60)          // a clock a little behind never goes backwards
        XCTAssertEqual(n.position(at: 99999), 837)       // and never past the end
        var paused = n; paused.playing = false
        XCTAssertEqual(paused.position(at: 1010), 60)
        XCTAssertNil(NowPlaying.decode(""))              // the phone clears it with an empty string
        XCTAssertNil(NowPlaying.decode(#"{"v":2}"#))
        XCTAssertNil(NowPlaying.decode("garbage"))
        XCTAssertEqual(RemoteCommand.allCases.map { $0.rawValue }, ["toggle", "back", "forward", "faster", "slower"])
    }
}
