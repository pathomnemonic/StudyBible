import Foundation
#if canImport(FoundationXML)
import FoundationXML   // on Linux; on Apple platforms XMLParser is in Foundation
#endif

/// One episode as the show's RSS feed presents it.
public struct FeedEpisode: Codable, Equatable {
    public var title: String
    /// The publisher's own file address, from the feed's <enclosure>. Only https addresses are kept.
    public var enclosure: URL
    public var bytes: Int?
    public var seconds: Int?
    public init(title: String, enclosure: URL, bytes: Int?, seconds: Int?) { self.title = title; self.enclosure = enclosure; self.bytes = bytes; self.seconds = seconds }
}

/// A show's public RSS feed, read the way a podcast app reads it: the show's name and author and each episode's title and file address, as the feed gives them.
public struct PodcastFeed: Codable, Equatable {
    public var show: String
    public var author: String
    public var episodes: [FeedEpisode]

    /// The episode whose title is `match` (ignoring case and surrounding spaces).
    public func episode(titled match: String) -> FeedEpisode? {
        let m = match.trimmingCharacters(in: .whitespaces).lowercased()
        return episodes.first { $0.title.trimmingCharacters(in: .whitespaces).lowercased() == m }
    }

    /// Parses RSS text. Returns nil if it is not a feed with at least one episode.
    public static func parse(_ data: Data) -> PodcastFeed? {
        let p = Parser()
        let x = XMLParser(data: data)
        x.delegate = p
        x.shouldResolveExternalEntities = false
        guard x.parse(), !p.episodes.isEmpty else { return nil }
        return PodcastFeed(show: p.show, author: p.author, episodes: p.episodes)
    }

    /// "00:07:34", "7:34" or "454" as seconds.
    static func seconds(_ text: String) -> Int? {
        let parts = text.trimmingCharacters(in: .whitespacesAndNewlines).split(separator: ":").map { Int($0) }
        guard !parts.isEmpty, !parts.contains(where: { $0 == nil }) else { return nil }
        return parts.compactMap { $0 }.reduce(0) { $0 * 60 + $1 }
    }

    private final class Parser: NSObject, XMLParserDelegate {
        var show = "", author = ""
        var episodes: [FeedEpisode] = []
        private var path: [String] = []
        private var text = ""
        private var itemTitle = "", itemURL: URL?, itemBytes: Int?, itemSeconds: Int?

        func parser(_ parser: XMLParser, didStartElement name: String, namespaceURI: String?, qualifiedName: String?, attributes a: [String: String] = [:]) {
            path.append(name); text = ""
            if name == "item" { itemTitle = ""; itemURL = nil; itemBytes = nil; itemSeconds = nil }
            if name == "enclosure", path.contains("item"), let u = a["url"].flatMap(URL.init(string:)), u.scheme == "https" { itemURL = u; itemBytes = a["length"].flatMap { Int($0) } }
        }
        func parser(_ parser: XMLParser, foundCharacters string: String) { text += string }
        func parser(_ parser: XMLParser, foundCDATA CDATABlock: Data) { text += String(data: CDATABlock, encoding: .utf8) ?? "" }
        func parser(_ parser: XMLParser, didEndElement name: String, namespaceURI: String?, qualifiedName: String?) {
            let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
            let inItem = path.contains("item")
            switch name {
            case "title": if inItem { itemTitle = t } else if path.count == 3 && show.isEmpty { show = t }   // rss > channel > title
            case "itunes:author": if !inItem && author.isEmpty { author = t }
            case "itunes:duration": if inItem { itemSeconds = PodcastFeed.seconds(t) }
            case "item": if let u = itemURL, !itemTitle.isEmpty { episodes.append(FeedEpisode(title: itemTitle, enclosure: u, bytes: itemBytes, seconds: itemSeconds)) }
            default: break
            }
            path.removeLast(); text = ""
        }
    }
}
