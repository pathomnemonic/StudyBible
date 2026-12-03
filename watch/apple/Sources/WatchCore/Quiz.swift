import Foundation

/// A small seeded random source, so a day's quiz is the same every time it is opened.
public struct SeededRandom: RandomNumberGenerator {
    private var state: UInt64
    public init(seed: UInt64) { state = seed == 0 ? 0x9E3779B97F4A7C15 : seed }
    public mutating func next() -> UInt64 {
        // splitmix64
        state &+= 0x9E3779B97F4A7C15
        var z = state
        z = (z ^ (z >> 30)) &* 0xBF58476D1CE4E5B9
        z = (z ^ (z >> 27)) &* 0x94D049BB133111EB
        return z ^ (z >> 31)
    }
    /// A stable seed from a text such as a date key and a game name.
    public static func seed(_ text: String) -> UInt64 {
        var h: UInt64 = 1469598103934665603
        for b in text.utf8 { h ^= UInt64(b); h = h &* 1099511628211 }
        return h
    }
}

public struct QuizQuestion: Equatable, Identifiable {
    public var id: String
    public var prompt: String
    public var options: [String]
    public var answerIndex: Int
    public var why: String?
    public init(id: String, prompt: String, options: [String], answerIndex: Int, why: String?) { self.id = id; self.prompt = prompt; self.options = options; self.answerIndex = answerIndex; self.why = why }
}

public enum Quiz {
    /// Three trivia questions for a day, the same for everyone that day. Easier ones first.
    public static func dailyTrivia(on key: String, data: WatchData, count: Int = 3) -> [QuizQuestion] {
        var rng = SeededRandom(seed: SeededRandom.seed("trivia-\(key)"))
        let pool = data.trivia.shuffled(using: &rng).prefix(count).sorted { $0.d < $1.d }
        return pool.map { QuizQuestion(id: $0.id, prompt: $0.q, options: $0.o, answerIndex: $0.a, why: $0.why) }
    }

    /// Who Said It: a verified saint line and four names, one of them right.
    public static func whoSaid(seed: String, data: WatchData, count: Int = 3) -> [QuizQuestion] {
        var rng = SeededRandom(seed: SeededRandom.seed("said-\(seed)"))
        let lines = data.saidLines
        let names = Array(Set(lines.map { $0.who })).sorted()
        guard lines.count >= 1, names.count >= 4 else { return [] }
        var out: [QuizQuestion] = []
        for line in lines.shuffled(using: &rng).prefix(count) {
            let others = names.filter { $0 != line.who }.shuffled(using: &rng).prefix(3)
            var options = Array(others) + [line.who]
            options.shuffle(using: &rng)
            out.append(QuizQuestion(id: line.id, prompt: "“\(line.text)”", options: options, answerIndex: options.firstIndex(of: line.who) ?? 0, why: line.who))
        }
        return out
    }

    /// Which Book: a short verse and four books.
    public static func whichBook(seed: String, data: WatchData, count: Int = 3) -> [QuizQuestion] {
        var rng = SeededRandom(seed: SeededRandom.seed("book-\(seed)"))
        let books = data.bookNames
        guard books.count >= 4 else { return [] }
        var out: [QuizQuestion] = []
        for v in data.memorize.shuffled(using: &rng).prefix(count) {
            let others = books.filter { $0 != v.book }.shuffled(using: &rng).prefix(3)
            var options = Array(others) + [v.book]
            options.shuffle(using: &rng)
            out.append(QuizQuestion(id: v.id, prompt: v.pages.joined(separator: " "), options: options, answerIndex: options.firstIndex(of: v.book) ?? 0, why: v.label))
        }
        return out
    }
}

/// Keeps score through a short quiz.
public struct QuizRun: Equatable {
    public private(set) var questions: [QuizQuestion]
    public private(set) var index = 0
    public private(set) var correct = 0
    public private(set) var lastWasRight: Bool? = nil

    public init(_ questions: [QuizQuestion]) { self.questions = questions }
    public var current: QuizQuestion? { index < questions.count ? questions[index] : nil }
    public var isOver: Bool { index >= questions.count }

    /// Answer the current question; returns whether it was right.
    @discardableResult
    public mutating func answer(_ option: Int) -> Bool {
        guard let q = current else { return false }
        let right = option == q.answerIndex
        if right { correct += 1 }
        lastWasRight = right
        index += 1
        return right
    }
}
