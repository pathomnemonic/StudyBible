import Foundation

public enum ReviewGrade { case again, good }

/// One verse in the review deck. A small spaced-repetition scheduler: Again brings the card back in ten minutes; Good lengthens the gap.
public struct ReviewCard: Codable, Equatable, Identifiable {
    public var id: String
    public var due: Date
    public var intervalDays: Double
    public var ease: Double
    public var reps: Int
    public var updatedAt: Date

    public init(id: String, due: Date, intervalDays: Double = 0, ease: Double = 2.3, reps: Int = 0, updatedAt: Date = Date(timeIntervalSince1970: 0)) {
        self.id = id; self.due = due; self.intervalDays = intervalDays; self.ease = ease; self.reps = reps; self.updatedAt = updatedAt
    }

    public mutating func grade(_ g: ReviewGrade, now: Date) {
        updatedAt = now
        switch g {
        case .again:
            reps = 0
            intervalDays = 0
            ease = max(1.3, ease - 0.2)
            due = now.addingTimeInterval(10 * 60)
        case .good:
            reps += 1
            let next: Double
            switch reps {
            case 1: next = 1
            case 2: next = 3
            default: next = max(1, (intervalDays * ease).rounded())
            }
            intervalDays = next
            due = now.addingTimeInterval(next * 86400)
        }
    }
}

public struct ReviewDeck: Codable, Equatable {
    public var cards: [String: ReviewCard] = [:]
    public init() {}

    /// A new verse joins the deck, due now.
    public mutating func add(_ id: String, now: Date) { if cards[id] == nil { cards[id] = ReviewCard(id: id, due: now) } }

    /// The cards due now, most overdue first; `limit` of them (a sitting is three or four cards).
    public func due(now: Date, limit: Int = 4) -> [ReviewCard] {
        cards.values.filter { $0.due <= now }.sorted { $0.due < $1.due }.prefix(limit).map { $0 }
    }

    public mutating func grade(_ id: String, _ g: ReviewGrade, now: Date) { cards[id]?.grade(g, now: now) }

    /// Merge with another copy: for each card the one graded last wins.
    public mutating func merge(_ other: ReviewDeck) {
        for (id, c) in other.cards { if let mine = cards[id], mine.updatedAt >= c.updatedAt { continue }; cards[id] = c }
    }
}
