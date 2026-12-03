import SwiftUI
#if canImport(WatchCore)
import WatchCore
#endif

/// Listen to the recording that goes with a devotion: download it (once), play it with Bluetooth headphones, skip, pause, delete.
struct AudioView: View {
    @EnvironmentObject var audio: AudioStore
    let track: AudioTrack

    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                Text(track.title).font(.headline).multilineTextAlignment(.center)
                Text(PrayerTimer.clock(track.seconds)).font(.footnote).foregroundStyle(.secondary)
                switch audio.state(track) {
                case .notDownloaded:
                    Button("Download") { audio.download(track) }
                    Text("About \(track.seconds * 16 / 1000 + 1) MB over Wi-Fi or your phone. The file is kept on the watch until you delete it.").font(.caption2).foregroundStyle(.secondary).multilineTextAlignment(.center)
                case .downloading:
                    ProgressView("Downloading")
                case .ready:
                    if audio.playingId == track.devotion {
                        Text("\(PrayerTimer.clock(Int(audio.position))) of \(PrayerTimer.clock(track.seconds))").font(.footnote.monospacedDigit())
                        HStack {
                            Button { audio.skip(-15) } label: { Image(systemName: "gobackward.15") }
                            Button { audio.isPlaying ? audio.pause() : audio.resume() } label: { Image(systemName: audio.isPlaying ? "pause.fill" : "play.fill") }
                            Button { audio.skip(15) } label: { Image(systemName: "goforward.15") }
                        }
                        Button("Stop") { audio.stop() }
                    } else {
                        Button { Task { await audio.play(track) } } label: { Label("Play", systemImage: "play.fill") }
                    }
                    Button("Delete download\(audio.size(track).map { " (\($0))" } ?? "")", role: .destructive) { audio.delete(track) }
                case .failed(let why):
                    Text(why).font(.caption2).foregroundStyle(.red).multilineTextAlignment(.center)
                    Button("Try again") { audio.download(track) }
                }
                Text(track.credit).font(.system(size: 10)).foregroundStyle(.secondary).multilineTextAlignment(.center)
            }
        }
        .navigationTitle("Listen")
    }
}
