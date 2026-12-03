import Foundation

public struct Intention: Codable, Equatable, Identifiable {
    public var id: String
    public var text: String
    public var done: Bool
    public var createdAt: Date
    public var updatedAt: Date
    public var deleted: Bool
    public init(id: String = UUID().uuidString, text: String, done: Bool = false, createdAt: Date = Date(), updatedAt: Date = Date(), deleted: Bool = false) {
        self.id = id; self.text = text; self.done = done; self.createdAt = createdAt; self.updatedAt = updatedAt; self.deleted = deleted
    }
}

public struct Note: Codable, Equatable, Identifiable {
    public var id: String
    public var text: String
    public var createdAt: Date
    public var updatedAt: Date
    public var deleted: Bool
    public init(id: String = UUID().uuidString, text: String, createdAt: Date = Date(), updatedAt: Date = Date(), deleted: Bool = false) {
        self.id = id; self.text = text; self.createdAt = createdAt; self.updatedAt = updatedAt; self.deleted = deleted
    }
}

/// Short things the person says or types on the watch: intentions to tick off and quick notes. Notes are capped, like the dictation they come from.
public struct Journal: Codable, Equatable {
    public static let noteLimit = 400
    public static let intentionLimit = 140
    public var intentions: [Intention] = []
    public var notes: [Note] = []
    public init() {}

    public var openIntentions: [Intention] { intentions.filter { !$0.deleted && !$0.done }.sorted { $0.createdAt > $1.createdAt } }
    public var doneIntentions: [Intention] { intentions.filter { !$0.deleted && $0.done }.sorted { $0.updatedAt > $1.updatedAt } }
    public var liveNotes: [Note] { notes.filter { !$0.deleted }.sorted { $0.createdAt > $1.createdAt } }

    @discardableResult
    public mutating func addIntention(_ text: String, now: Date = Date()) -> Intention? {
        let t = Self.clean(text, limit: Self.intentionLimit)
        guard !t.isEmpty else { return nil }
        let i = Intention(text: t, createdAt: now, updatedAt: now)
        intentions.append(i)
        return i
    }
    public mutating func toggleIntention(_ id: String, now: Date = Date()) {
        guard let k = intentions.firstIndex(where: { $0.id == id }) else { return }
        intentions[k].done.toggle(); intentions[k].updatedAt = now
    }
    public mutating func deleteIntention(_ id: String, now: Date = Date()) {
        guard let k = intentions.firstIndex(where: { $0.id == id }) else { return }
        intentions[k].deleted = true; intentions[k].updatedAt = now
    }
    @discardableResult
    public mutating func addNote(_ text: String, now: Date = Date()) -> Note? {
        let t = Self.clean(text, limit: Self.noteLimit)
        guard !t.isEmpty else { return nil }
        let n = Note(text: t, createdAt: now, updatedAt: now)
        notes.append(n)
        return n
    }
    public mutating func deleteNote(_ id: String, now: Date = Date()) {
        guard let k = notes.firstIndex(where: { $0.id == id }) else { return }
        notes[k].deleted = true; notes[k].updatedAt = now
    }

    /// Text trimmed, whitespace collapsed, and cut to the limit at a word.
    public static func clean(_ text: String, limit: Int) -> String {
        let t = text.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        guard t.count > limit else { return t }
        let cut = String(t.prefix(limit))
        if let sp = cut.lastIndex(of: " ") { return String(cut[cut.startIndex..<sp]) }
        return cut
    }

    /// Merge another copy (from the phone): each record the later change wins, and a deletion is kept.
    public mutating func merge(_ other: Journal) {
        intentions = Self.mergeById(intentions, other.intentions) { $0.id } newer: { $0.updatedAt }
        notes = Self.mergeById(notes, other.notes) { $0.id } newer: { $0.updatedAt }
    }

    private static func mergeById<T>(_ a: [T], _ b: [T], id: (T) -> String, newer: (T) -> Date) -> [T] {
        var out: [String: T] = [:]
        for x in a + b { if let old = out[id(x)], newer(old) >= newer(x) { continue }; out[id(x)] = x }
        return Array(out.values)
    }
}

/// The examination of conscience: which questions are ticked. It lives on the watch only and is never sent anywhere.
public struct ExamState: Codable, Equatable {
    public var ticked: Set<String> = []
    public init() {}
    public static func key(lens: String, section: String, index: Int) -> String { "\(lens)/\(section)/\(index)" }
    public mutating func toggle(_ key: String) { if ticked.contains(key) { ticked.remove(key) } else { ticked.insert(key) } }
    public mutating func clear() { ticked = [] }
}
