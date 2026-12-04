import SwiftUI
#if canImport(WatchCore)
import WatchCore
#endif

/// Today, one short screen at a time: the day, the verse, the saint's words, the question, the readings, the saint of the day.
struct TodayView: View {
    @EnvironmentObject var model: AppModel

    var body: some View {
        if let day = model.today {
            TabView {
                header(day)
                if let v = day.verse { versePages(v, day: day) }
                if let s = day.saint { ForEach(Array(s.pages.enumerated()), id: \.offset) { i, p in saintPage(s, page: p, index: i) } }
                if let q = day.question { page { Eyebrow(text: "A question for today", color: tint(day)); Text(q).font(.body) } }
                if let r = day.readings { readings(r) }
                if let sd = day.saintOfDay { saintOfDay(sd) }
                if !day.duties.isEmpty { duties(day) }
                handoff
            }
            .tabViewStyle(.verticalPage)
            .handoff(Handoff.today(model.todayKey))
            .navigationTitle("Today")
            .navigationBarTitleDisplayMode(.inline)
        } else {
            ReadingPage { Text("Today's page is not in this version of the app yet. Update Cathology on your iPhone.").font(.footnote) }
        }
    }

    private func tint(_ d: Day) -> Color { model.settings.seasonColor ? d.liturgicalColor.color : .secondary }

    private func page<C: View>(@ViewBuilder _ c: @escaping () -> C) -> some View { ReadingPage { c() } }

    private func header(_ d: Day) -> some View {
        page {
            Text(dateLine).font(.caption).foregroundStyle(.secondary)
            Text(d.name).font(.headline).foregroundStyle(tint(d))
            Text(d.season).font(.footnote).foregroundStyle(.secondary)
            if d.isFastDay { Label("Fast or abstain", systemImage: "fork.knife").font(.footnote) }
        }
    }

    private var dateLine: String {
        let f = DateFormatter(); f.dateFormat = "EEEE, MMMM d"
        return f.string(from: model.now)
    }

    private func versePages(_ v: Verse, day: Day) -> some View {
        ForEach(Array(v.pages.enumerated()), id: \.offset) { i, p in
            page {
                if i == 0 { Eyebrow(text: v.label, color: tint(day)) }
                Text(p).font(.body)
                if v.pages.count > 1 { Text("\(i + 1) of \(v.pages.count)").font(.caption2).foregroundStyle(.secondary) }
            }
        }
    }

    private func saintPage(_ s: Saint, page p: String, index i: Int) -> some View {
        page {
            Text("“\(i == 0 ? "" : "…")\(p)\(i == s.pages.count - 1 ? "”" : "…")").font(.body)
            if i == s.pages.count - 1 { Text("— \(s.who)").font(.footnote).foregroundStyle(.secondary) }
        }
    }

    private func readings(_ r: Readings) -> some View {
        page {
            Eyebrow(text: "Mass readings")
            if let x = r.first { Text("First: \(x)").font(.footnote) }
            if let x = r.psalm { Text("Psalm: \(x)").font(.footnote) }
            if let x = r.second { Text("Second: \(x)").font(.footnote) }
            if let x = r.gospel { Text("Gospel: \(x)").font(.footnote).bold() }
            OnPhoneNote()
        }
        .handoff(Handoff.readings(model.todayKey))
    }

    private func saintOfDay(_ s: SaintOfDay) -> some View {
        page {
            Eyebrow(text: "Saint of the day")
            Text(s.name).font(.headline)
            if !s.blurb.isEmpty { Text(s.blurb).font(.footnote) }
            Text("From Butler's Lives of the Saints").font(.caption2).foregroundStyle(.secondary)
            OnPhoneNote()
        }
        .handoff(Handoff.feast(model.todayKey))
    }

    private func duties(_ d: Day) -> some View {
        page {
            Eyebrow(text: "Today the Church asks")
            ForEach(Array(d.duties.enumerated()), id: \.offset) { _, x in Text(x.title).font(.footnote) }
        }
    }

    private var handoff: some View {
        page {
            Eyebrow(text: "On your iPhone")
            Text("Open the Handoff icon to see today in the app, or to make today's picture card.").font(.footnote)
        }
        .handoff(Handoff.card(model.todayKey))
    }
}
