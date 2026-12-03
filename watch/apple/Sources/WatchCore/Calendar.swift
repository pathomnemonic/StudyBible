import Foundation

public struct UpcomingDay: Equatable {
    public var key: String
    public var inDays: Int
    public var day: Day
    public init(key: String, inDays: Int, day: Day) { self.key = key; self.inDays = inDays; self.day = day }
}

public enum CalendarGlance {
    /// The next `count` days starting at `from`, for the week view.
    public static func week(from key: String, count: Int = 7, data: WatchData) -> [UpcomingDay] {
        (0..<count).compactMap { i in
            guard let k = DateKey.adding(i, to: key), let d = data.day(k) else { return nil }
            return UpcomingDay(key: k, inDays: i, day: d)
        }
    }

    /// The next solemnity or feast after `key` (not today), searching up to a year ahead.
    public static func nextFeast(after key: String, data: WatchData, horizon: Int = 370) -> UpcomingDay? {
        next(after: key, data: data, horizon: horizon) { $0.isSolemnityOrFeast }
    }

    /// The next day of fasting or abstinence after `key`.
    public static func nextFast(after key: String, data: WatchData, horizon: Int = 370) -> UpcomingDay? {
        next(after: key, data: data, horizon: horizon) { $0.isFastDay }
    }

    private static func next(after key: String, data: WatchData, horizon: Int, where match: (Day) -> Bool) -> UpcomingDay? {
        guard let start = DateKey.dayNumber(key) else { return nil }
        for i in 1...horizon {
            let k = DateKey.key(fromDayNumber: start + i)
            if let d = data.day(k), match(d) { return UpcomingDay(key: k, inDays: i, day: d) }
        }
        return nil
    }
}

/// What a complication shows for a moment in time.
public struct ComplicationModel: Equatable {
    public var dayName: String
    public var short: String
    public var color: LiturgicalColor
    public var nextFeastName: String?
    public var nextFeastInDays: Int?
    public var saintName: String?

    public init(dayName: String, short: String, color: LiturgicalColor, nextFeastName: String?, nextFeastInDays: Int?, saintName: String?) {
        self.dayName = dayName; self.short = short; self.color = color; self.nextFeastName = nextFeastName; self.nextFeastInDays = nextFeastInDays; self.saintName = saintName
    }

    public static func make(on key: String, data: WatchData) -> ComplicationModel {
        let day = data.day(key)
        let feast = CalendarGlance.nextFeast(after: key, data: data)
        return ComplicationModel(
            dayName: day?.name ?? "Cathology",
            short: shortName(day?.name ?? "Cathology"),
            color: day?.liturgicalColor ?? .green,
            nextFeastName: feast?.day.name,
            nextFeastInDays: feast?.inDays,
            saintName: day?.saintOfDay?.name)
    }

    /// A name that fits a small slot: "Tuesday of the First week of Advent" becomes "Tue, Advent wk 1" style where it can, else the first words.
    public static func shortName(_ name: String) -> String {
        if name.count <= 18 { return name }
        if let r = name.range(of: " of the ") {
            let head = String(name[name.startIndex..<r.lowerBound])
            let tail = String(name[r.upperBound...])
            let abbrev = ["Monday": "Mon", "Tuesday": "Tue", "Wednesday": "Wed", "Thursday": "Thu", "Friday": "Fri", "Saturday": "Sat", "Sunday": "Sun"]
            if let h = abbrev[head] { return "\(h), \(tail)" }
        }
        return String(name.prefix(18)).trimmingCharacters(in: .whitespaces) + "…"
    }
}
