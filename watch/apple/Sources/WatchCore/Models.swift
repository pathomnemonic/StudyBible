import Foundation

// The data packs written by scripts/watch/build.ts. Field names match the JSON exactly.

public struct Verse: Codable, Equatable { public var label: String; public var pages: [String] }
public struct Saint: Codable, Equatable { public var who: String; public var pages: [String] }
public struct Readings: Codable, Equatable { public var first: String?; public var psalm: String?; public var second: String?; public var gospel: String? }
public struct Duty: Codable, Equatable { public var kind: String; public var title: String }
public struct SaintOfDay: Codable, Equatable { public var name: String; public var blurb: String }

/// One liturgical day, as the Today screen carries it.
public struct Day: Codable, Equatable {
    public var name: String
    public var season: String
    public var color: String
    public var rank: String
    public var verse: Verse?
    public var saint: Saint?
    public var question: String?
    public var readings: Readings?
    public var duties: [Duty]
    public var saintOfDay: SaintOfDay?
}

public struct Prayer: Codable, Equatable, Identifiable { public var id: String; public var title: String; public var tags: [String]; public var pages: [String] }

public struct Mystery: Codable, Equatable { public var title: String; public var refs: String; public var fruit: String }
public struct MysterySet: Codable, Equatable, Identifiable { public var id: String; public var name: String; public var days: [Int]; public var mysteries: [Mystery] }

public struct DevotionStep: Codable, Equatable {
    public var title: String
    public var pages: [String]
    public var refs: String?
    public var count: Int?
    public var seconds: Int?
    public var note: String?
}
public struct Devotion: Codable, Equatable, Identifiable { public var id: String; public var name: String; public var blurb: String; public var steps: [DevotionStep] }
public struct DevotionsPack: Codable, Equatable { public var mysteries: [MysterySet]; public var devotions: [Devotion] }

public struct NovenaDay: Codable, Equatable { public var title: String; public var refs: String?; public var prayer: [String] }
public struct Novena: Codable, Equatable, Identifiable { public var id: String; public var name: String; public var blurb: String; public var opening: [String]; public var days: [NovenaDay] }

public struct ExamSection: Codable, Equatable, Identifiable { public var id: String; public var title: String; public var qs: [String] }
public struct ExamLens: Codable, Equatable, Identifiable { public var id: String; public var title: String; public var blurb: String; public var sections: [ExamSection] }

public struct TriviaQ: Codable, Equatable, Identifiable { public var id: String; public var d: Int; public var q: String; public var o: [String]; public var a: Int; public var why: String }
public struct SaidLine: Codable, Equatable, Identifiable { public var id: String; public var text: String; public var who: String }
public struct MemVerse: Codable, Equatable, Identifiable { public var id: String; public var book: String; public var label: String; public var pages: [String] }

public struct BiayDay: Codable, Equatable { public var day: Int; public var title: String; public var passages: [String] }
public struct AdventDay: Codable, Equatable { public var passages: [String] }
public struct AdventPlan: Codable, Equatable { public var name: String; public var days: [AdventDay] }
public struct PlansPack: Codable, Equatable { public var biay: [BiayDay]; public var advent: AdventPlan }

public struct Manifest: Codable, Equatable { public var version: Int; public var from: String; public var to: String; public var days: Int }

/// Which podcast episode goes with which devotion. `feed` is the show's public RSS address; `match` is the episode title to look for in it (a lookup key, never shown).
/// The pack holds no audio, no file address and no title: those come from the feed itself.
public struct AudioMatch: Codable, Equatable { public var devotion: String; public var match: String }
public struct AudioPack: Codable, Equatable {
    public var feed: String
    public var episodes: [AudioMatch]
    public init(feed: String, episodes: [AudioMatch]) { self.feed = feed; self.episodes = episodes }
}

/// What is playing on the phone, as the phone's app publishes it. The watch counts the seconds on from `at` while it plays.
public struct NowPlaying: Codable, Equatable {
    public var v: Int
    public var title: String
    public var album: String
    public var playing: Bool
    public var position: Int
    public var duration: Int
    public var rate: Double
    public var at: Int
    public var fwd: Int
    public var back: Int

    /// The place in seconds at `now` (epoch seconds), counting on at the playing speed, never past the end.
    public func position(at now: Int) -> Int {
        guard playing else { return position }
        let p = position + Int((Double(max(0, now - at)) * rate).rounded())
        return duration > 0 ? min(duration, p) : p
    }

    public static func decode(_ text: String) -> NowPlaying? {
        guard !text.isEmpty, let d = text.data(using: .utf8), let n = try? JSONDecoder().decode(NowPlaying.self, from: d), n.v == 1 else { return nil }
        return n
    }
}

/// The five commands the watch can send to the phone's player.
public enum RemoteCommand: String, CaseIterable { case toggle, back, forward, faster, slower }
