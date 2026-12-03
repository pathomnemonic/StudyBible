import SwiftUI
#if canImport(WatchCore)
import WatchCore
#endif

/// Listen to the show's recording that goes with a devotion. The show's name and the episode's title are shown as the feed presents them.
/// Nothing is fetched until the person taps Download; the file comes from the publisher's own address in the feed and stays on this watch.
struct AudioView: View {
    @EnvironmentObject var model: AppModel
    @EnvironmentObject var audio: AudioStore
    let devotion: String

    private var match: String? { model.data.audioMatch(for: devotion) }
    private var episode: FeedEpisode? { audio.episode(matching: match) }
    private var meta: AudioStore.Meta? { audio.meta(devotion) }
    private var title: String { episode?.title ?? meta?.title ?? match ?? "" }
    private var seconds: Int? { episode?.seconds ?? meta?.seconds }

    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                Text(title).font(.headline).multilineTextAlignment(.center)
                if let s = seconds { Text(PrayerTimer.clock(s)).font(.footnote).foregroundStyle(.secondary) }
                switch audio.state(devotion) {
                case .notDownloaded:
                    if let e = episode {
                        Button("Download") { audio.download(devotion, episode: e) }
                        Text("\(e.bytes.map { "\(($0 + 524_288) / 1_048_576) MB" } ?? "A large file") from the publisher, over Wi-Fi or your phone. It stays on this watch until you delete it, and is not shared or backed up.").font(.caption2).foregroundStyle(.secondary).multilineTextAlignment(.center)
                    } else if audio.feedFailed {
                        Text("Could not reach the show's feed. Check the connection.").font(.caption2).foregroundStyle(.red).multilineTextAlignment(.center)
                        Button("Try again") { Task { await audio.loadFeed(model.data.audioPack.feed) } }
                    } else if audio.feed != nil {
                        Text("This episode is not in the show's feed right now.").font(.caption2).foregroundStyle(.secondary)
                    } else { ProgressView("Reading the feed") }
                case .downloading:
                    ProgressView("Downloading")
                case .ready:
                    if audio.playingId == devotion {
                        Text("\(PrayerTimer.clock(Int(audio.position))) of \(PrayerTimer.clock(seconds ?? 0))").font(.footnote.monospacedDigit())
                        HStack {
                            Button { audio.skip(-15) } label: { Image(systemName: "gobackward.15") }
                            Button { audio.isPlaying ? audio.pause() : audio.resume() } label: { Image(systemName: audio.isPlaying ? "pause.fill" : "play.fill") }
                            Button { audio.skip(15) } label: { Image(systemName: "goforward.15") }
                        }
                        Button("Stop") { audio.stop() }
                    } else {
                        Button { Task { await audio.play(devotion) } } label: { Label("Play", systemImage: "play.fill") }
                    }
                    Button("Delete download\(audio.size(devotion).map { " (\($0))" } ?? "")", role: .destructive) { audio.delete(devotion) }
                case .failed(let why):
                    Text(why).font(.caption2).foregroundStyle(.red).multilineTextAlignment(.center)
                    if let e = episode { Button("Try again") { audio.download(devotion, episode: e) } }
                }
                // the show and author as the feed gives them
                let show = audio.feed?.show ?? meta?.show ?? ""
                let author = audio.feed?.author ?? meta?.author ?? ""
                if !show.isEmpty { Text([show, author].filter { !$0.isEmpty }.joined(separator: " · ")).font(.system(size: 10)).foregroundStyle(.secondary).multilineTextAlignment(.center) }
            }
        }
        .navigationTitle("Listen")
        .task { await audio.loadFeed(model.data.audioPack.feed) }
    }
}
