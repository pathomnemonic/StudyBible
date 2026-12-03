import Foundation

/// Everything that is shared between the watch and the phone, in one value. Both sides keep a copy and merge in the one they receive.
/// The examination of conscience and the rosary position are deliberately not here: they stay on the watch.
public struct WireState: Codable, Equatable {
    public var v: Int = 1
    public var plan: PlanProgress
    public var deck: ReviewDeck
    public var journal: Journal
    public var reminders: [Reminder]

    public init(plan: PlanProgress = PlanProgress(), deck: ReviewDeck = ReviewDeck(), journal: Journal = Journal(), reminders: [Reminder] = Reminders.defaults()) {
        self.plan = plan; self.deck = deck; self.journal = journal; self.reminders = reminders
    }

    public mutating func merge(_ other: WireState) {
        plan.merge(other.plan)
        deck.merge(other.deck)
        journal.merge(other.journal)
        reminders = Reminders.merge(reminders, other.reminders)
    }

    /// The text form carried over WatchConnectivity (a single string value, so it fits any of its transports).
    public func encoded() -> String? {
        let enc = JSONEncoder(); enc.dateEncodingStrategy = .secondsSince1970
        return (try? enc.encode(self)).flatMap { String(data: $0, encoding: .utf8) }
    }
    public static func decode(_ text: String) -> WireState? {
        let dec = JSONDecoder(); dec.dateDecodingStrategy = .secondsSince1970
        guard let d = text.data(using: .utf8), let s = try? dec.decode(WireState.self, from: d), s.v == 1 else { return nil }
        return s
    }
}

/// Small objects saved as one JSON file each, in a folder (the app's documents on a watch). Dates are written as seconds so the phone side reads them the same way.
public final class JSONFileStore<T: Codable> {
    private let url: URL
    public init(directory: URL, name: String) {
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        url = directory.appendingPathComponent(name)
    }
    public func load(default value: T) -> T {
        guard let d = try? Data(contentsOf: url) else { return value }
        let dec = JSONDecoder(); dec.dateDecodingStrategy = .secondsSince1970
        return (try? dec.decode(T.self, from: d)) ?? value
    }
    public func save(_ value: T) {
        let enc = JSONEncoder(); enc.dateEncodingStrategy = .secondsSince1970
        if let d = try? enc.encode(value) { try? d.write(to: url, options: .atomic) }
    }
}
