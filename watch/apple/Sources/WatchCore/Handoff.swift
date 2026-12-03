import Foundation

/// Addresses in the phone app and the web app, so anything too long for the wrist can be opened where it can be read (Handoff opens them on the iPhone).
public enum Handoff {
    public static let base = "https://pathomnemonic.github.io/StudyBible/"

    public static func today(_ date: String) -> URL { url("#/today?d=\(date)") }
    public static func readings(_ date: String) -> URL { url("#/pray/readings/\(date)") }
    public static func feast(_ date: String) -> URL { url("#/feast/\(date)") }
    public static func catechism(_ n: Int) -> URL { url("#/study/catechism/\(n)") }
    public static func plans() -> URL { url("#/pray/plans") }
    public static func journal() -> URL { url("#/pray/journal") }
    public static func intentions() -> URL { url("#/pray/intentions") }
    public static func card(_ date: String) -> URL { url("#/card?d=\(date)") }

    private static func url(_ path: String) -> URL { URL(string: base + path) ?? URL(string: base)! }
}

/// Catechism paragraphs are fetched from the app's own site (a hundred paragraphs to a file) and kept; only the opening is shown on the wrist.
public enum CatechismLookup {
    public static let maxParagraph = 2865
    public static func fileName(for n: Int) -> String { "p\(n / 100).json" }
    public static func remoteURL(for n: Int) -> URL { URL(string: "\(Handoff.base)data/ccc/\(fileName(for: n))")! }
    public static func clamp(_ n: Int) -> Int { min(max(n, 1), maxParagraph) }

    public struct Paragraph: Codable, Equatable { public var n: Int; public var t: String }

    public static func find(_ n: Int, in data: Data) -> Paragraph? {
        guard let all = try? JSONDecoder().decode([Paragraph].self, from: data) else { return nil }
        return all.first { $0.n == n }
    }

    /// The opening of a paragraph for the wrist, cut at a word, with whether more remains.
    public static func opening(_ text: String, limit: Int = 300) -> (text: String, more: Bool) {
        let t = text.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        guard t.count > limit else { return (t, false) }
        let cut = String(t.prefix(limit))
        let end = cut.lastIndex(of: " ") ?? cut.endIndex
        return (String(cut[cut.startIndex..<end]) + "…", true)
    }
}
