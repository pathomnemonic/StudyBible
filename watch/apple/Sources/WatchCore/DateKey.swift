import Foundation

/// Dates as the app keeps them: "YYYY-MM-DD" in the reader's own calendar, and a day number that is immune to daylight saving.
public enum DateKey {
    /// The reader's calendar day for an instant, as "YYYY-MM-DD".
    public static func string(_ date: Date, calendar: Calendar = .current) -> String {
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 1970, c.month ?? 1, c.day ?? 1)
    }

    /// Days since 1970-01-01 for a "YYYY-MM-DD" key (calendar arithmetic, so two keys always differ by whole days, daylight saving or not).
    public static func dayNumber(_ key: String) -> Int? {
        let p = key.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3, (1...12).contains(p[1]), (1...31).contains(p[2]) else { return nil }
        // days from civil (Howard Hinnant's algorithm)
        let y = p[1] <= 2 ? p[0] - 1 : p[0]
        let era = (y >= 0 ? y : y - 399) / 400
        let yoe = y - era * 400
        let mp = (p[1] + 9) % 12
        let doy = (153 * mp + 2) / 5 + p[2] - 1
        let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
        return era * 146097 + doe - 719468
    }

    public static func key(fromDayNumber n: Int) -> String {
        let z = n + 719468
        let era = (z >= 0 ? z : z - 146096) / 146097
        let doe = z - era * 146097
        let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
        let y = yoe + era * 400
        let doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
        let mp = (5 * doy + 2) / 153
        let d = doy - (153 * mp + 2) / 5 + 1
        let m = mp < 10 ? mp + 3 : mp - 9
        return String(format: "%04d-%02d-%02d", m <= 2 ? y + 1 : y, m, d)
    }

    public static func adding(_ days: Int, to key: String) -> String? {
        guard let n = dayNumber(key) else { return nil }
        return Self.key(fromDayNumber: n + days)
    }

    /// 0 = Sunday ... 6 = Saturday.
    public static func weekday(_ key: String) -> Int? {
        guard let n = dayNumber(key) else { return nil }
        // 1970-01-01 was a Thursday (4)
        return ((n % 7) + 7 + 4) % 7
    }

    /// Whole days from `from` to `to` (negative if `to` is earlier).
    public static func daysBetween(_ from: String, _ to: String) -> Int? {
        guard let a = dayNumber(from), let b = dayNumber(to) else { return nil }
        return b - a
    }
}
