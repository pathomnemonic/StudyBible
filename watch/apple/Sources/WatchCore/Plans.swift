import Foundation

/// Where the person is in a reading plan, kept as a start date and the days ticked off.
public struct PlanProgress: Codable, Equatable {
    public var biayStart: String?
    public var biayDone: Set<Int> = []
    public var adventDone: Set<Int> = []
    public var updatedAt: Date = Date(timeIntervalSince1970: 0)
    public init() {}

    /// Today's day in Bible in a Year, 1 to 365, counted in calendar days from the start (never in 24-hour periods, so daylight saving cannot shift it).
    public func biayDay(on key: String) -> Int? {
        guard let s = biayStart, let n = DateKey.daysBetween(s, key), n >= 0 else { return nil }
        return min(365, n + 1)
    }

    /// The first day not yet ticked off, up to today (the one to catch up on), else today.
    public func nextBiayDay(on key: String) -> Int? {
        guard let today = biayDay(on: key) else { return nil }
        return (1...today).first { !biayDone.contains($0) } ?? today
    }

    public mutating func startBiay(on key: String, now: Date = Date()) { biayStart = key; biayDone = []; updatedAt = now }
    public mutating func toggleBiay(_ day: Int, now: Date = Date()) {
        if biayDone.contains(day) { biayDone.remove(day) } else { biayDone.insert(day) }
        updatedAt = now
    }

    /// Advent plan day for a date, 1 to the plan length, from the first Sunday of Advent.
    public static func adventDay(on key: String, adventStart: String, length: Int) -> Int? {
        guard let n = DateKey.daysBetween(adventStart, key), n >= 0, n < length else { return nil }
        return n + 1
    }

    public mutating func merge(_ other: PlanProgress) {
        if other.updatedAt > updatedAt { self = other } else if other.updatedAt == updatedAt { biayDone.formUnion(other.biayDone); adventDone.formUnion(other.adventDone) }
    }
}

/// The day of a novena the person is on, from the date it was begun.
public struct NovenaProgress: Codable, Equatable {
    public var started: [String: String] = [:]   // novena id to the date key it began
    public var done: [String: Set<Int>] = [:]
    public init() {}

    public func day(of id: String, on key: String, length: Int) -> Int? {
        guard let s = started[id], let n = DateKey.daysBetween(s, key), n >= 0, n < length else { return nil }
        return n + 1
    }
    public mutating func start(_ id: String, on key: String) { started[id] = key; done[id] = [] }
    public mutating func tick(_ id: String, day: Int) { done[id, default: []].insert(day) }
    public mutating func stop(_ id: String) { started[id] = nil; done[id] = nil }
}
