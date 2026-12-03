import Foundation

public enum ReminderKind: String, Codable, CaseIterable { case morning, angelusMorning, angelusNoon, angelusEvening, mercyHour, evening, reading }

public struct Reminder: Codable, Equatable, Identifiable {
    public var id: String { kind.rawValue }
    public var kind: ReminderKind
    public var title: String
    public var hour: Int
    public var minute: Int
    public var enabled: Bool
    /// An Angelus reminder uses the bell pattern.
    public var bell: Bool { [.angelusMorning, .angelusNoon, .angelusEvening].contains(kind) }
    public var updatedAt: Date

    public init(kind: ReminderKind, title: String, hour: Int, minute: Int, enabled: Bool, updatedAt: Date = Date(timeIntervalSince1970: 0)) {
        self.kind = kind; self.title = title; self.hour = hour; self.minute = minute; self.enabled = enabled; self.updatedAt = updatedAt
    }
}

public enum Reminders {
    /// The reminders offered, all off until the person turns them on.
    public static func defaults() -> [Reminder] {
        [
            Reminder(kind: .morning, title: "Morning prayer", hour: 7, minute: 0, enabled: false),
            Reminder(kind: .angelusMorning, title: "Angelus", hour: 6, minute: 0, enabled: false),
            Reminder(kind: .angelusNoon, title: "Angelus", hour: 12, minute: 0, enabled: false),
            Reminder(kind: .angelusEvening, title: "Angelus", hour: 18, minute: 0, enabled: false),
            Reminder(kind: .mercyHour, title: "The Three O'Clock Hour", hour: 15, minute: 0, enabled: false),
            Reminder(kind: .evening, title: "Evening prayer", hour: 21, minute: 0, enabled: false),
            Reminder(kind: .reading, title: "Today's reading", hour: 8, minute: 0, enabled: false),
        ]
    }

    /// Valid hour and minute only; anything else (an empty saved time) is left out rather than firing at once.
    public static func valid(_ r: Reminder) -> Bool { (0...23).contains(r.hour) && (0...59).contains(r.minute) }

    /// The next time this reminder fires after `now`.
    public static func nextFire(_ r: Reminder, after now: Date, calendar: Calendar = .current) -> Date? {
        guard r.enabled, valid(r) else { return nil }
        var c = calendar.dateComponents([.year, .month, .day], from: now)
        c.hour = r.hour; c.minute = r.minute; c.second = 0
        guard var t = calendar.date(from: c) else { return nil }
        if t <= now { t = calendar.date(byAdding: .day, value: 1, to: t) ?? t }
        return t
    }

    /// The soonest of the enabled reminders, for a complication.
    public static func next(_ rs: [Reminder], after now: Date, calendar: Calendar = .current) -> (Reminder, Date)? {
        rs.compactMap { r in nextFire(r, after: now, calendar: calendar).map { (r, $0) } }.min { $0.1 < $1.1 }
    }

    /// Merge two copies of the reminder settings: for each reminder the one changed last wins.
    public static func merge(_ a: [Reminder], _ b: [Reminder]) -> [Reminder] {
        var out: [ReminderKind: Reminder] = [:]
        for r in a + b { if let old = out[r.kind], old.updatedAt >= r.updatedAt { continue }; out[r.kind] = r }
        return ReminderKind.allCases.compactMap { out[$0] }
    }
}
