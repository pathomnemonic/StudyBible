import SwiftUI
#if canImport(WatchCore)
import WatchCore
#endif

struct LearnHome: View {
    @EnvironmentObject var model: AppModel
    var body: some View {
        List {
            NavigationLink { ReviewView() } label: { BadgeRow(title: "Verse review", icon: "rectangle.stack", value: model.dueCards.count > 0 ? String(model.dueCards.count) : nil) }
            NavigationLink { QuizView(title: "Daily trivia") { Quiz.dailyTrivia(on: model.todayKey, data: model.data) } } label: { Text("Daily trivia") }
            NavigationLink { QuizView(title: "Who said it?") { Quiz.whoSaid(seed: "\(model.todayKey)-\(Int(Date().timeIntervalSince1970 / 60))", data: model.data) } } label: { Text("Who said it?") }
            NavigationLink { QuizView(title: "Which book?") { Quiz.whichBook(seed: "\(model.todayKey)-\(Int(Date().timeIntervalSince1970 / 60))", data: model.data) } } label: { Text("Which book?") }
            NavigationLink { CatechismView() } label: { Text("Catechism by number") }
            NavigationLink { VerseDeckView() } label: { Text("Add verses to review") }
        }
        .navigationTitle("Learn")
    }
}

/// A sitting of the verse review: the due cards, three or four at a time. Reveal the verse, then Again or Good.
struct ReviewView: View {
    @EnvironmentObject var model: AppModel
    @State private var queue: [ReviewCard] = []
    @State private var shown = false
    @State private var loaded = false

    var body: some View {
        Group {
            if let c = queue.first, let v = model.data.memorize.first(where: { $0.id == c.id }) {
                VStack(spacing: 6) {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(v.label).font(.headline)
                            if shown { Text(v.pages.joined(separator: " ")).font(.footnote) } else { Text("Say it from memory, then reveal.").font(.footnote).foregroundStyle(.secondary) }
                        }.frame(maxWidth: .infinity, alignment: .leading)
                    }
                    if shown {
                        HStack {
                            Button("Again") { grade(.again) }.tint(.red)
                            Button("Good") { grade(.good) }.tint(.green)
                        }
                    } else { Button("Reveal") { shown = true } }
                }
            } else {
                ReadingPage {
                    Text(model.wire.deck.cards.isEmpty ? "Add a few verses first." : "Nothing due right now. Well done.").font(.footnote)
                    NavigationLink("Add verses") { VerseDeckView() }
                }
            }
        }
        .navigationTitle("Review")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { if !loaded { queue = model.dueCards; loaded = true } }
    }

    private func grade(_ g: ReviewGrade) {
        guard let c = queue.first else { return }
        model.grade(c.id, g)
        Haptics.play(g == .good ? .success : .retry)
        queue.removeFirst()
        shown = false
    }
}

struct VerseDeckView: View {
    @EnvironmentObject var model: AppModel
    var body: some View {
        List(model.data.memorize) { v in
            let inDeck = model.wire.deck.cards[v.id] != nil
            Button { if !inDeck { model.addToDeck(v.id); Haptics.play(.click) } } label: {
                HStack { Image(systemName: inDeck ? "checkmark.circle.fill" : "plus.circle"); Text(v.label).font(.footnote) }
            }
        }
        .navigationTitle("Verses")
    }
}

/// A short quiz: one question at a time, four answers, a haptic for right and wrong, a score at the end.
struct QuizView: View {
    let title: String
    let make: () -> [QuizQuestion]
    @State private var run = QuizRun([])
    @State private var started = false
    @State private var feedback: QuizQuestion?

    var body: some View {
        Group {
            if let fb = feedback {
                ReadingPage {
                    Text(run.lastWasRight == true ? "Right" : "Not quite").font(.headline).foregroundStyle(run.lastWasRight == true ? .green : .red)
                    Text("Answer: \(fb.options[fb.answerIndex])").font(.footnote)
                    if let w = fb.why { Text(w).font(.caption).foregroundStyle(.secondary) }
                    Button(run.isOver ? "See score" : "Next") { feedback = nil }
                }
            } else if let q = run.current {
                ScrollView {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(q.prompt).font(.footnote)
                        ForEach(Array(q.options.enumerated()), id: \.offset) { i, o in
                            Button { answer(i, q) } label: { Text(o).font(.footnote).frame(maxWidth: .infinity, alignment: .leading) }
                        }
                    }
                }
            } else if started {
                ReadingPage {
                    Text("\(run.correct) of \(run.questions.count)").font(.title2)
                    Button("Another round") { run = QuizRun(make()); started = true }
                }
            } else {
                Text("Nothing to ask yet.").font(.footnote)
            }
        }
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { if !started { run = QuizRun(make()); started = true } }
    }

    private func answer(_ i: Int, _ q: QuizQuestion) {
        let right = run.answer(i)
        Haptics.play(right ? .success : .failure)
        feedback = q
    }
}

/// A Catechism paragraph by number. Turn the Digital Crown to choose; the opening is shown and Handoff opens the whole paragraph on the iPhone.
struct CatechismView: View {
    @EnvironmentObject var model: AppModel
    @State private var number: Double = 1
    @State private var paragraph: CatechismLookup.Paragraph?
    @State private var loading = false
    @State private var failed = false

    var body: some View {
        VStack(spacing: 6) {
            Text("CCC \(Int(number))").font(.title3).monospacedDigit()
                .focusable()
                .digitalCrownRotation($number, from: 1, through: Double(CatechismLookup.maxParagraph), by: 1, sensitivity: .medium, isContinuous: false, isHapticFeedbackEnabled: true)
            Button("Read") { Task { await load() } }
            if loading { ProgressView() }
            if failed { Text("Could not load. Check the connection.").font(.caption2) }
            if let p = paragraph {
                let o = CatechismLookup.opening(p.t)
                ScrollView { VStack(alignment: .leading) { Text(o.text).font(.footnote); if o.more { OnPhoneNote() } } }
            }
        }
        .handoff(Handoff.catechism(Int(number)))
        .navigationTitle("Catechism")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func load() async {
        loading = true; failed = false; paragraph = nil
        paragraph = await model.catechism(Int(number))
        failed = paragraph == nil
        loading = false
    }
}
