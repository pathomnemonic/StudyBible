import SwiftUI
#if canImport(WatchCore)
import WatchCore
#endif

struct PlanHome: View {
    @EnvironmentObject var model: AppModel
    var body: some View {
        List {
            NavigationLink { ReadingsView() } label: { Text("Mass readings") }
            NavigationLink { BiayView() } label: { Text("Bible in a Year") }
            NavigationLink { AdventView() } label: { Text("Advent walk") }
            NavigationLink { WeekView() } label: { Text("The week ahead") }
            NavigationLink { IntentionsView() } label: { BadgeRow(title: "Intentions", icon: "heart", value: model.wire.journal.openIntentions.count > 0 ? String(model.wire.journal.openIntentions.count) : nil) }
            NavigationLink { NotesView() } label: { Text("Notes") }
        }
        .navigationTitle("Plan")
    }
}

struct ReadingsView: View {
    @EnvironmentObject var model: AppModel
    var body: some View {
        List {
            section("Today", key: model.todayKey)
            if let k = DateKey.adding(1, to: model.todayKey) { section("Tomorrow", key: k) }
            Text("Citations only. Open Handoff to read them on your iPhone.").font(.caption2).foregroundStyle(.secondary)
        }
        .handoff(Handoff.readings(model.todayKey))
        .navigationTitle("Readings")
    }

    @ViewBuilder private func section(_ title: String, key: String) -> some View {
        if let d = model.day(key) {
            Section(title) {
                Text(d.name).font(.footnote).foregroundStyle(d.liturgicalColor.color)
                if let r = d.readings {
                    if let x = r.first { Text("First: \(x)").font(.footnote) }
                    if let x = r.psalm { Text("Psalm: \(x)").font(.footnote) }
                    if let x = r.second { Text("Second: \(x)").font(.footnote) }
                    if let x = r.gospel { Text("Gospel: \(x)").font(.footnote).bold() }
                } else { Text("Readings not listed for this day.").font(.footnote) }
            }
        }
    }
}

struct BiayView: View {
    @EnvironmentObject var model: AppModel
    var body: some View {
        let plan = model.wire.plan
        Group {
            if let today = plan.biayDay(on: model.todayKey), let next = plan.nextBiayDay(on: model.todayKey), let d = model.data.plans.biay.first(where: { $0.day == next }) {
                ReadingPage {
                    Eyebrow(text: next == today ? "Day \(next) of 365" : "Catch up: day \(next) of 365")
                    Text(d.title).font(.headline)
                    Text(d.passages.joined(separator: ", ")).font(.footnote)
                    Button(plan.biayDone.contains(next) ? "Done" : "Mark done") { model.toggleBiay(next); Haptics.play(.success) }
                    if next < today { Text("\(today - next) day(s) behind: that is fine.").font(.caption2).foregroundStyle(.secondary) }
                }
            } else {
                ReadingPage {
                    Text("Read the whole Bible in a year, a few chapters a day.").font(.footnote)
                    Button("Start today") { model.startBiay() }
                }
            }
        }
        .handoff(Handoff.plans())
        .navigationTitle("In a year")
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct AdventView: View {
    @EnvironmentObject var model: AppModel
    var body: some View {
        // the first Sunday of Advent is the first day of the season in the data: look for it in the weeks around today
        let plan = model.data.plans.advent
        let start = adventStart()
        Group {
            if let s = start, let day = PlanProgress.adventDay(on: model.todayKey, adventStart: s, length: plan.days.count) {
                ReadingPage {
                    Eyebrow(text: "Day \(day) of \(plan.days.count)")
                    Text(plan.days[day - 1].passages.joined(separator: ", ")).font(.headline)
                    Text(plan.name).font(.caption2).foregroundStyle(.secondary)
                }
            } else {
                ReadingPage { Text("The Advent walk runs from the First Sunday of Advent to December 22.").font(.footnote) }
            }
        }
        .navigationTitle("Advent")
        .navigationBarTitleDisplayMode(.inline)
    }

    /// The most recent day (up to 60 days back) the calendar names as a First Sunday of Advent.
    private func adventStart() -> String? {
        for back in 0..<60 {
            guard let k = DateKey.adding(-back, to: model.todayKey), let d = model.day(k) else { continue }
            if d.name.hasPrefix("First Sunday of Advent") { return k }
        }
        return nil
    }
}

struct WeekView: View {
    @EnvironmentObject var model: AppModel
    var body: some View {
        List {
            ForEach(CalendarGlance.week(from: model.todayKey, data: model.data), id: \.key) { u in
                VStack(alignment: .leading, spacing: 2) {
                    Text(label(u)).font(.caption2).foregroundStyle(.secondary)
                    Text(u.day.name).font(.footnote).foregroundStyle(u.day.liturgicalColor.color)
                    if u.day.isFastDay { Text("Fast or abstain").font(.caption2) }
                }
            }
            if let f = CalendarGlance.nextFeast(after: model.todayKey, data: model.data) { Text("Next feast: \(f.day.name) in \(f.inDays) days").font(.caption) }
            if let f = CalendarGlance.nextFast(after: model.todayKey, data: model.data) { Text("Next fast: in \(f.inDays) days").font(.caption) }
        }
        .navigationTitle("Week")
    }

    private func label(_ u: UpcomingDay) -> String { u.inDays == 0 ? "Today" : u.inDays == 1 ? "Tomorrow" : u.key }
}

struct IntentionsView: View {
    @EnvironmentObject var model: AppModel
    @State private var text = ""
    var body: some View {
        List {
            TextField("Add an intention (speak or type)", text: $text)
                .onSubmit { if !text.trimmingCharacters(in: .whitespaces).isEmpty { model.addIntention(text); text = ""; Haptics.play(.click) } }
            ForEach(model.wire.journal.openIntentions) { i in
                Button { model.toggleIntention(i.id) } label: { HStack(alignment: .top) { Image(systemName: "circle"); Text(i.text).font(.footnote) } }
                    .swipeActions { Button("Delete", role: .destructive) { model.deleteIntention(i.id) } }
            }
            if !model.wire.journal.doneIntentions.isEmpty {
                Section("Done") {
                    ForEach(model.wire.journal.doneIntentions) { i in
                        Button { model.toggleIntention(i.id) } label: { HStack(alignment: .top) { Image(systemName: "checkmark.circle.fill"); Text(i.text).font(.footnote).strikethrough() } }
                            .swipeActions { Button("Delete", role: .destructive) { model.deleteIntention(i.id) } }
                    }
                }
            }
        }
        .handoff(Handoff.intentions())
        .navigationTitle("Intentions")
    }
}

struct NotesView: View {
    @EnvironmentObject var model: AppModel
    @State private var text = ""
    var body: some View {
        List {
            TextField("A note (speak or type)", text: $text)
                .onSubmit { if !text.trimmingCharacters(in: .whitespaces).isEmpty { model.addNote(text); text = ""; Haptics.play(.click) } }
            ForEach(model.wire.journal.liveNotes) { n in
                Text(n.text).font(.footnote).swipeActions { Button("Delete", role: .destructive) { model.deleteNote(n.id) } }
            }
            Text("Notes up to \(Journal.noteLimit) characters. They are saved on this watch and your iPhone.").font(.caption2).foregroundStyle(.secondary)
        }
        .handoff(Handoff.journal())
        .navigationTitle("Notes")
    }
}
