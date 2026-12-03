import Foundation

public enum WatchDataError: Error, Equatable { case missing(String), unreadable(String) }

/// Loads and holds the data packs from a folder (the app's bundle on a watch, `watch/data` in tests). Day files load by year, on first use.
public final class WatchData {
    public let directory: URL
    private var dayYears: [String: [String: Day]] = [:]
    private var cache: [String: Any] = [:]

    public init(directory: URL) { self.directory = directory }

    private func load<T: Decodable>(_ file: String, as type: T.Type) throws -> T {
        let url = directory.appendingPathComponent(file)
        guard let data = try? Data(contentsOf: url) else { throw WatchDataError.missing(file) }
        do { return try JSONDecoder().decode(T.self, from: data) } catch { throw WatchDataError.unreadable("\(file): \(error)") }
    }

    private func pack<T: Decodable>(_ file: String, as type: T.Type, empty: T) -> T {
        if let hit = cache[file] as? T { return hit }
        let v = (try? load(file, as: type)) ?? empty
        cache[file] = v
        return v
    }

    public lazy var manifest: Manifest? = try? load("manifest.json", as: Manifest.self)

    /// The day for a "YYYY-MM-DD" key, or nil outside the dates the packs cover.
    public func day(_ key: String) -> Day? {
        let year = String(key.prefix(4))
        if dayYears[year] == nil { dayYears[year] = (try? load("days-\(year).json", as: [String: Day].self)) ?? [:] }
        return dayYears[year]?[key]
    }

    public var prayers: [Prayer] { pack("prayers.json", as: [Prayer].self, empty: []) }
    public var devotionsPack: DevotionsPack { pack("devotions.json", as: DevotionsPack.self, empty: DevotionsPack(mysteries: [], devotions: [])) }
    public var devotions: [Devotion] { devotionsPack.devotions }
    public var mysterySets: [MysterySet] { devotionsPack.mysteries }
    public var novenas: [Novena] { pack("novenas.json", as: [Novena].self, empty: []) }
    public var examination: [ExamLens] { pack("examination.json", as: [ExamLens].self, empty: []) }
    public var trivia: [TriviaQ] { pack("trivia.json", as: [TriviaQ].self, empty: []) }
    public var saidLines: [SaidLine] { pack("whosaid.json", as: [SaidLine].self, empty: []) }
    public var memorize: [MemVerse] { pack("memorize.json", as: [MemVerse].self, empty: []) }
    public var bookNames: [String] { pack("books.json", as: [String].self, empty: []) }
    public var plans: PlansPack { pack("plans.json", as: PlansPack.self, empty: PlansPack(biay: [], advent: AdventPlan(name: "", days: []))) }

    public var audioPack: AudioPack { pack("audio.json", as: AudioPack.self, empty: AudioPack(feed: "", episodes: [])) }
    /// The episode title that goes with a devotion (by devotion id), if it has a recording.
    public func audioMatch(for devotion: String) -> String? { audioPack.episodes.first { $0.devotion == devotion }?.match }

    public func devotion(_ id: String) -> Devotion? { devotions.first { $0.id == id } }

    /// The mysteries of the rosary for a weekday (0 = Sunday).
    public func mysteries(forWeekday weekday: Int) -> MysterySet? { mysterySets.first { $0.days.contains(weekday) } ?? mysterySets.first }
}
