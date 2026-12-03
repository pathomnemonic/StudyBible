import SwiftUI
#if canImport(WatchCore)
import WatchCore
#endif

struct PrayHome: View {
    @EnvironmentObject var model: AppModel

    var body: some View {
        List {
            if let r = model.todaysRosary {
                NavigationLink { BeadView(devotion: r) } label: { Label("Rosary", systemImage: "circle.grid.3x3").badge(Text(r.name.replacingOccurrences(of: "The Rosary — ", with: "").replacingOccurrences(of: " mysteries", with: ""))) }
            }
            ForEach(["divine-mercy", "seven-sorrows", "angelus", "regina-caeli", "stations"], id: \.self) { id in
                if let d = model.data.devotion(id) { NavigationLink { BeadView(devotion: d) } label: { Text(shortName(d.name)) } }
            }
            // the show's recordings: only the Rosary sets and the Divine Mercy Chaplet, read from its public feed and downloaded on demand
            if let id = model.todaysRosary?.id, model.data.audioMatch(for: id) != nil {
                NavigationLink { AudioView(devotion: id) } label: { Label("Listen to the Rosary", systemImage: "headphones") }
            }
            if model.data.audioMatch(for: "divine-mercy") != nil {
                NavigationLink { AudioView(devotion: "divine-mercy") } label: { Label("Listen to the Chaplet", systemImage: "headphones") }
            }
            NavigationLink { DevotionList() } label: { Text("More devotions") }
            NavigationLink { PrayerList() } label: { Text("Prayers") }
            NavigationLink { NovenaList() } label: { Text("Novenas") }
            NavigationLink { ExamHome() } label: { Text("Examination of conscience") }
        }
        .navigationTitle("Pray")
    }

    private func shortName(_ n: String) -> String { n.replacingOccurrences(of: "Chaplet of ", with: "Chaplet: ") }
}

struct DevotionList: View {
    @EnvironmentObject var model: AppModel
    private let skip: Set<String> = ["divine-mercy", "seven-sorrows", "angelus", "regina-caeli", "stations"]
    var body: some View {
        List {
            ForEach(model.data.devotions.filter { !skip.contains($0.id) && !$0.id.hasPrefix("rosary-") }) { d in
                NavigationLink { BeadView(devotion: d) } label: { Text(d.name) }
            }
            ForEach(model.data.devotions.filter { $0.id.hasPrefix("rosary-") }) { d in
                NavigationLink { BeadView(devotion: d) } label: { Text(d.name.replacingOccurrences(of: "The Rosary — ", with: "Rosary: ")) }
            }
        }
        .navigationTitle("Devotions")
    }
}

/// Walks a devotion by taps: the step's title, its prayer (if shown), and the count of beads, with a haptic for each bead and a firmer one at the end of a decade.
struct BeadView: View {
    @EnvironmentObject var model: AppModel
    let devotion: Devotion
    @State private var session: BeadSession
    @State private var showText = false
    @State private var offered = true

    init(devotion: Devotion) {
        self.devotion = devotion
        _session = State(initialValue: BeadSession(devotionId: devotion.id))
    }

    var body: some View {
        Group {
            if offered, let r = model.beads.resumable(devotion.id) {
                VStack(spacing: 8) {
                    Text("Continue where you stopped?").font(.footnote)
                    Button("Resume") { session = r; offered = false }
                    Button("Start again") { model.clearBeads(devotion.id); offered = false }
                }
            } else if session.isFinished(devotion) {
                VStack(spacing: 8) {
                    Image(systemName: "checkmark.circle").font(.largeTitle).foregroundStyle(.green)
                    Text("Amen").font(.headline)
                    Button("Again") { session = BeadSession(devotionId: devotion.id); model.clearBeads(devotion.id) }
                }
            } else {
                stepView
            }
        }
        .navigationTitle(devotion.name.replacingOccurrences(of: "The Rosary — ", with: "").replacingOccurrences(of: " mysteries", with: ""))
        .navigationBarTitleDisplayMode(.inline)
    }

    private var stepView: some View {
        let step = session.step(devotion)!
        let need = session.needed(devotion)
        return VStack(spacing: 4) {
            ScrollView {
                VStack(alignment: .leading, spacing: 4) {
                    Text(step.title).font(.headline)
                    if let n = step.note { Text(n).font(.footnote).foregroundStyle(.secondary) }
                    if let r = step.refs { Text(r).font(.caption).foregroundStyle(.secondary) }
                    if model.settings.rosaryText || devotion.id == "stations" || devotion.steps.count < 12 {
                        ForEach(Array(step.pages.enumerated()), id: \.offset) { _, p in Text(p).font(.footnote) }
                    }
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
            if need > 1 { Text("\(session.tapsInStep) / \(need)").font(.title3).monospacedDigit() }
            HStack {
                Button { session.back(devotion); model.saveBeads(session) } label: { Image(systemName: "arrow.uturn.backward") }.frame(width: 44)
                Button { advance() } label: { Text(need > 1 ? "Bead" : "Next").frame(maxWidth: .infinity) }.buttonStyle(.borderedProminent)
            }
            ProgressView(value: Double(session.progress(devotion).done), total: Double(max(1, session.progress(devotion).total)))
        }
    }

    private func advance() {
        let e = session.tap(devotion)
        Haptics.bead(e)
        if e == .finished { model.clearBeads(devotion.id) } else { model.saveBeads(session) }
    }
}

struct PrayerList: View {
    @EnvironmentObject var model: AppModel
    var body: some View {
        List(model.data.prayers) { p in
            NavigationLink { PagedText(pages: p.pages, caption: p.title).navigationTitle(p.title) } label: { Text(p.title) }
        }
        .navigationTitle("Prayers")
    }
}

struct NovenaList: View {
    @EnvironmentObject var model: AppModel
    var body: some View {
        List(model.data.novenas) { n in
            NavigationLink { NovenaView(novena: n) } label: {
                VStack(alignment: .leading) {
                    Text(n.name).lineLimit(2)
                    if let d = model.novena.day(of: n.id, on: model.todayKey, length: n.days.count) { Text("Day \(d) of \(n.days.count)").font(.caption2).foregroundStyle(.green) }
                }
            }
        }
        .navigationTitle("Novenas")
    }
}

struct NovenaView: View {
    @EnvironmentObject var model: AppModel
    let novena: Novena
    var body: some View {
        let day = model.novena.day(of: novena.id, on: model.todayKey, length: novena.days.count)
        Group {
            if let d = day, d >= 1, d <= novena.days.count {
                let nd = novena.days[d - 1]
                TabView {
                    ReadingPage {
                        Eyebrow(text: "Day \(d) of \(novena.days.count)")
                        Text(nd.title).font(.headline)
                        if let r = nd.refs { Text(r).font(.footnote).foregroundStyle(.secondary) }
                    }
                    ForEach(Array(nd.prayer.enumerated()), id: \.offset) { _, p in ReadingPage { Text(p).font(.body) } }
                    ReadingPage {
                        let done = model.novena.done[novena.id]?.contains(d) ?? false
                        Button(done ? "Today is done" : "Mark today done") { var n = model.novena; n.tick(novena.id, day: d); model.novena = n }.disabled(done)
                        Button("Stop this novena") { var n = model.novena; n.stop(novena.id); model.novena = n }
                    }
                }
                .tabViewStyle(.verticalPage)
            } else {
                ReadingPage {
                    Text(novena.blurb).font(.footnote)
                    Button("Begin today") { var n = model.novena; n.start(novena.id, on: model.todayKey); model.novena = n }
                }
            }
        }
        .navigationTitle(novena.name)
        .navigationBarTitleDisplayMode(.inline)
    }
}

/// The examination of conscience. Ticks are kept on the watch only: they are never sent to the phone or anywhere else.
struct ExamHome: View {
    @EnvironmentObject var model: AppModel
    var body: some View {
        List {
            Text("What you tick here stays on this watch.").font(.caption2).foregroundStyle(.secondary)
            ForEach(model.data.examination) { lens in
                NavigationLink { ExamLensView(lens: lens) } label: { Text(lens.title) }
            }
            Button("Clear all ticks") { var e = model.exam; e.clear(); model.exam = e }
        }
        .navigationTitle("Examination")
    }
}

struct ExamLensView: View {
    @EnvironmentObject var model: AppModel
    let lens: ExamLens
    var body: some View {
        List(lens.sections) { s in
            NavigationLink { ExamSectionView(lens: lens, section: s) } label: { Text(s.title).lineLimit(3).font(.footnote) }
        }
        .navigationTitle(lens.title)
    }
}

struct ExamSectionView: View {
    @EnvironmentObject var model: AppModel
    let lens: ExamLens
    let section: ExamSection
    var body: some View {
        List {
            Text(section.title).font(.footnote).foregroundStyle(.secondary)
            ForEach(Array(section.qs.enumerated()), id: \.offset) { i, q in
                let key = ExamState.key(lens: lens.id, section: section.id, index: i)
                Button {
                    var e = model.exam; e.toggle(key); model.exam = e
                } label: {
                    HStack(alignment: .top) {
                        Image(systemName: model.exam.ticked.contains(key) ? "checkmark.circle.fill" : "circle")
                        Text(q).font(.footnote)
                    }
                }
            }
        }
        .navigationTitle("Questions")
    }
}
