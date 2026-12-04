import Foundation
import AVFoundation
import Combine
#if canImport(WatchCore)
import WatchCore
#endif

/// A podcast client for one show, "The Holy Rosary": it reads the show's public RSS feed, lists the episodes as the feed presents them, and when the person taps Download
/// this watch fetches the episode file straight from the publisher's own address in the feed, as any podcast app does.
/// No audio is bundled in the app, and nothing is hosted by us. The downloaded copy stays on this watch for the person's own listening: it is never uploaded, shared or synced
/// onward, and is kept out of device backups. Only the Rosary sets and the Divine Mercy Chaplet are offered.
@MainActor
final class AudioStore: NSObject, ObservableObject {
    enum State: Equatable { case notDownloaded, downloading, ready, failed(String) }

    /// What is kept beside a downloaded file, so its name shows even with no connection.
    struct Meta: Codable, Equatable { var show: String; var author: String; var title: String; var bytes: Int?; var seconds: Int? }

    @Published private(set) var feed: PodcastFeed?
    @Published private(set) var feedFailed = false
    @Published private(set) var states: [String: State] = [:]
    @Published private(set) var playingId: String?
    @Published private(set) var isPlaying = false
    @Published private(set) var position: Double = 0

    private let dir: URL
    private var player: AVAudioPlayer?
    private var ticker: Timer?

    override init() {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        dir = base.appendingPathComponent("audio", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        super.init()
    }

    // MARK: the feed

    /// Reads the show's feed (once per launch unless it failed). Only https feeds are read.
    func loadFeed(_ address: String) async {
        guard feed == nil, let url = URL(string: address), url.scheme == "https" else { return }
        feedFailed = false
        do {
            let (data, response) = try await URLSession.shared.data(from: url)
            guard (response as? HTTPURLResponse)?.statusCode == 200, let f = PodcastFeed.parse(data) else { throw URLError(.cannotParseResponse) }
            feed = f
        } catch { feedFailed = true }
    }

    /// The feed's episode for a devotion, matched by title.
    func episode(matching title: String?) -> FeedEpisode? { title.flatMap { feed?.episode(titled: $0) } }

    // MARK: files

    private func fileURL(_ devotion: String) -> URL { dir.appendingPathComponent("\(devotion).mp3") }
    private func metaURL(_ devotion: String) -> URL { dir.appendingPathComponent("\(devotion).json") }
    func meta(_ devotion: String) -> Meta? { (try? Data(contentsOf: metaURL(devotion))).flatMap { try? JSONDecoder().decode(Meta.self, from: $0) } }
    func state(_ devotion: String) -> State { states[devotion] ?? (FileManager.default.fileExists(atPath: fileURL(devotion).path) ? .ready : .notDownloaded) }

    func download(_ devotion: String, episode: FeedEpisode) {
        guard state(devotion) != .downloading, episode.enclosure.scheme == "https" else { return }
        let m = Meta(show: feed?.show ?? "", author: feed?.author ?? "", title: episode.title, bytes: episode.bytes, seconds: episode.seconds)
        states[devotion] = .downloading
        Task {
            do {
                let (tmp, response) = try await URLSession.shared.download(from: episode.enclosure)
                guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
                var dest = fileURL(devotion)
                try? FileManager.default.removeItem(at: dest)
                try FileManager.default.moveItem(at: tmp, to: dest)
                // for this person's listening on this watch only: not part of any backup
                var v = URLResourceValues(); v.isExcludedFromBackup = true
                try? dest.setResourceValues(v)
                try? JSONEncoder().encode(m).write(to: metaURL(devotion))
                states[devotion] = .ready
            } catch {
                states[devotion] = .failed("Could not download. Check the connection and try again.")
            }
        }
    }

    func delete(_ devotion: String) {
        if playingId == devotion { stop() }
        try? FileManager.default.removeItem(at: fileURL(devotion))
        try? FileManager.default.removeItem(at: metaURL(devotion))
        states[devotion] = .notDownloaded
    }

    func size(_ devotion: String) -> String? {
        guard let n = (try? FileManager.default.attributesOfItem(atPath: fileURL(devotion).path))?[.size] as? Int else { return nil }
        return String(format: "%.1f MB", Double(n) / 1_048_576)
    }

    // MARK: playing

    func play(_ devotion: String) async {
        guard state(devotion) == .ready else { return }
        if playingId == devotion, let p = player { p.play(); isPlaying = true; startTicker(); return }
        do {
            // long-form audio: on a watch this routes to Bluetooth headphones and keeps playing with the wrist down
            let s = AVAudioSession.sharedInstance()
            try s.setCategory(.playback, mode: .spokenAudio, policy: .longFormAudio)
            try await s.activate()
            let p = try AVAudioPlayer(contentsOf: fileURL(devotion))
            p.delegate = self
            p.prepareToPlay()
            p.play()
            player = p; playingId = devotion; isPlaying = true; startTicker()
        } catch {
            states[devotion] = .failed("Could not play. Connect Bluetooth headphones and try again.")
        }
    }

    func pause() { player?.pause(); isPlaying = false; ticker?.invalidate() }
    func resume() { player?.play(); isPlaying = true; startTicker() }
    func skip(_ seconds: Double) { guard let p = player else { return }; p.currentTime = max(0, min(p.duration - 0.5, p.currentTime + seconds)); position = p.currentTime }
    func stop() { player?.stop(); player = nil; playingId = nil; isPlaying = false; position = 0; ticker?.invalidate() }

    private func startTicker() {
        ticker?.invalidate()
        ticker = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in Task { @MainActor in self?.position = self?.player?.currentTime ?? 0 } }
    }
}

extension AudioStore: AVAudioPlayerDelegate {
    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in self.stop() }
    }
}
