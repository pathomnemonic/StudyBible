import Foundation
import WatchCore

// Uses the library exactly as the watch app and its complications do, from outside the module, so a missing `public` is a build error here.
let dir = URL(fileURLWithPath: CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "../data")
let data = WatchData(directory: dir)
let key = DateKey.string(Date())
_ = DateKey.weekday(key); _ = DateKey.adding(1, to: key); _ = DateKey.daysBetween(key, key)
if let d = data.day("2026-12-08") {
    _ = d.name; _ = d.liturgicalColor.rgb; _ = d.isFastDay; _ = d.isSolemnityOrFeast; _ = d.verse?.pages; _ = d.saint?.who; _ = d.question; _ = d.readings?.gospel; _ = d.duties; _ = d.saintOfDay?.blurb
}
let rosary = data.devotion("rosary-joyful")!
var s = BeadSession(devotionId: rosary.id)
let e: BeadEvent = s.tap(rosary); _ = e; s.back(rosary); _ = s.progress(rosary).done; _ = s.step(rosary)?.pages; _ = s.needed(rosary); _ = s.isFinished(rosary)
var mem = BeadMemory(); mem.save(s); _ = mem.resumable(rosary.id); mem.clear(rosary.id)
_ = RosaryDay.devotionId(forWeekday: 0, data: data); _ = data.mysteries(forWeekday: 1)
var rs = Reminders.defaults(); rs[0].enabled = true; rs[0].hour = 7; _ = Reminders.valid(rs[0]); _ = Reminders.next(rs, after: Date()); _ = Reminders.merge(rs, rs)
_ = Reminder(kind: .evening, title: "x", hour: 21, minute: 0, enabled: true, updatedAt: Date())
var deck = ReviewDeck(); deck.add("a", now: Date()); deck.grade("a", .good, now: Date()); _ = deck.due(now: Date())
var run = QuizRun(Quiz.dailyTrivia(on: key, data: data)); _ = run.current?.options; _ = run.answer(0); _ = run.isOver; _ = run.correct; _ = run.lastWasRight; _ = run.questions.count
_ = Quiz.whoSaid(seed: "s", data: data); _ = Quiz.whichBook(seed: "s", data: data)
_ = QuizQuestion(id: "1", prompt: "p", options: ["a", "b", "c", "d"], answerIndex: 0, why: nil)
var plan = PlanProgress(); plan.startBiay(on: key); plan.toggleBiay(1); _ = plan.biayDay(on: key); _ = plan.nextBiayDay(on: key); _ = plan.biayDone; _ = PlanProgress.adventDay(on: key, adventStart: key, length: 24)
var nov = NovenaProgress(); nov.start("x", on: key); nov.tick("x", day: 1); _ = nov.day(of: "x", on: key, length: 9); nov.stop("x"); _ = nov.done["x"]
var j = Journal(); j.addIntention("a"); j.addNote("b"); _ = j.openIntentions; _ = j.doneIntentions; _ = j.liveNotes; j.toggleIntention("x"); j.deleteIntention("x"); j.deleteNote("x"); _ = Journal.noteLimit
var ex = ExamState(); ex.toggle(ExamState.key(lens: "a", section: "b", index: 0)); _ = ex.ticked; ex.clear()
var w = WireState(); w.merge(WireState()); _ = w.encoded().flatMap(WireState.decode); _ = w.plan; _ = w.deck; _ = w.journal; _ = w.reminders
let store = JSONFileStore<WireState>(directory: FileManager.default.temporaryDirectory, name: "apicheck.json"); store.save(w); _ = store.load(default: WireState())
_ = Handoff.today(key); _ = Handoff.readings(key); _ = Handoff.feast(key); _ = Handoff.card(key); _ = Handoff.plans(); _ = Handoff.journal(); _ = Handoff.intentions(); _ = Handoff.catechism(1)
_ = CatechismLookup.clamp(5); _ = CatechismLookup.fileName(for: 5); _ = CatechismLookup.remoteURL(for: 5); _ = CatechismLookup.maxParagraph; _ = CatechismLookup.find(1, in: Data()); _ = CatechismLookup.opening("x").more
_ = CalendarGlance.week(from: key, data: data).first?.day.name; _ = CalendarGlance.nextFeast(after: key, data: data)?.inDays; _ = CalendarGlance.nextFast(after: key, data: data)?.key
let c = ComplicationModel.make(on: key, data: data); _ = ComplicationModel(dayName: c.dayName, short: c.short, color: c.color, nextFeastName: nil, nextFeastInDays: nil, saintName: nil)
let t = PrayerTimer(title: "S", minutes: 5, chimeEveryMinutes: nil); _ = t.remaining(elapsed: 1); _ = t.chimeMoments; _ = PrayerTimer.clock(5); _ = PrayerTimer.presets; _ = LectioStage.verse
_ = data.prayers.first?.pages; _ = data.novenas.first?.days.first?.prayer; _ = data.examination.first?.sections; _ = data.memorize.first?.label; _ = data.plans.biay.first?.passages; _ = data.plans.advent.days; _ = data.bookNames; _ = data.mysterySets
print("api ok")
