import Foundation
import AVFoundation
#if canImport(WatchCore)
import WatchCore
#endif

/// Downloads one of the five recordings (the four Rosary sets and the Divine Mercy Chaplet) to the watch, and plays it.
/// Nothing is downloaded until the person taps Download; the file comes straight from the publisher's address in the data pack and is kept until they delete it.
@MainActor
final class AudioStore: NSObject, ObservableObject {
    enum State: Equatable { case notDownloaded, downloading, ready, failed(String) }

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

    func fileURL(_ t: AudioTrack) -> URL { dir.appendingPathComponent("\(t.devotion).mp3") }
    func state(_ t: AudioTrack) -> State { states[t.devotion] ?? (FileManager.default.fileExists(atPath: fileURL(t).path) ? .ready : .notDownloaded) }

    func download(_ t: AudioTrack) {
        guard state(t) != .downloading, let url = URL(string: t.url), url.scheme == "https" else { return }
        states[t.devotion] = .downloading
        Task {
            do {
                let (tmp, response) = try await URLSession.shared.download(from: url)
                guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
                let dest = fileURL(t)
                try? FileManager.default.removeItem(at: dest)
                try FileManager.default.moveItem(at: tmp, to: dest)
                states[t.devotion] = .ready
            } catch {
                states[t.devotion] = .failed("Could not download. Check the connection and try again.")
            }
        }
    }

    func delete(_ t: AudioTrack) {
        if playingId == t.devotion { stop() }
        try? FileManager.default.removeItem(at: fileURL(t))
        states[t.devotion] = .notDownloaded
    }

    func size(_ t: AudioTrack) -> String? {
        guard let n = (try? FileManager.default.attributesOfItem(atPath: fileURL(t).path))?[.size] as? Int else { return nil }
        return String(format: "%.1f MB", Double(n) / 1_048_576)
    }

    func play(_ t: AudioTrack) async {
        guard state(t) == .ready else { return }
        if playingId == t.devotion, let p = player { p.play(); isPlaying = true; startTicker(); return }
        do {
            // long-form audio: on a watch this routes to Bluetooth headphones and keeps playing with the wrist down
            let s = AVAudioSession.sharedInstance()
            try s.setCategory(.playback, mode: .spokenAudio, policy: .longFormAudio)
            try await s.activate()
            let p = try AVAudioPlayer(contentsOf: fileURL(t))
            p.delegate = self
            p.prepareToPlay()
            p.play()
            player = p; playingId = t.devotion; isPlaying = true; startTicker()
        } catch {
            states[t.devotion] = .failed("Could not play. Connect Bluetooth headphones and try again.")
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
