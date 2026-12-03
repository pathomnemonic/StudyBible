import Foundation

/// A timed time with God. Silence and Holy Hour timers run for a set length, with an optional chime at intervals.
public struct PrayerTimer: Equatable {
    public var title: String
    public var minutes: Int
    public var chimeEveryMinutes: Int?

    public init(title: String, minutes: Int, chimeEveryMinutes: Int? = nil) { self.title = title; self.minutes = minutes; self.chimeEveryMinutes = chimeEveryMinutes }

    public static let presets: [PrayerTimer] = [
        PrayerTimer(title: "Silence", minutes: 5, chimeEveryMinutes: nil),
        PrayerTimer(title: "Silence", minutes: 10, chimeEveryMinutes: nil),
        PrayerTimer(title: "Silence", minutes: 20, chimeEveryMinutes: nil),
        PrayerTimer(title: "Holy Hour", minutes: 60, chimeEveryMinutes: 15),
    ]

    public var totalSeconds: Int { minutes * 60 }

    /// Seconds left at `elapsed` seconds in (never below zero).
    public func remaining(elapsed: Int) -> Int { max(0, totalSeconds - max(0, elapsed)) }

    /// Elapsed seconds at which a chime sounds, not counting the end.
    public var chimeMoments: [Int] {
        guard let c = chimeEveryMinutes, c > 0 else { return [] }
        return stride(from: c * 60, to: totalSeconds, by: c * 60).map { $0 }
    }

    public static func clock(_ seconds: Int) -> String {
        let s = max(0, seconds)
        return String(format: "%d:%02d", s / 60, s % 60)
    }
}

/// Lectio on the wrist: the day's verse, then a timed silence, then the question.
public enum LectioStage: Equatable { case verse, silence, question }
