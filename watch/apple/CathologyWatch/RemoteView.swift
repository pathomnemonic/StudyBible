import SwiftUI
#if canImport(WatchCore)
import WatchCore
#endif

/// A remote for what is playing on the iPhone (the Bible in a Year, podcasts, chant, hymns): play or pause, skip back and forward, and the speed.
/// The sound stays on the phone. Needs the phone to be within reach.
struct RemoteView: View {
    @EnvironmentObject var model: AppModel

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            if let np = model.nowPlaying {
                VStack(spacing: 6) {
                    Text(np.title).font(.footnote).multilineTextAlignment(.center).lineLimit(3)
                    if !np.album.isEmpty { Text(np.album).font(.system(size: 10)).foregroundStyle(.secondary).lineLimit(1) }
                    Text("\(PrayerTimer.clock(np.position(at: Int(context.date.timeIntervalSince1970)))) of \(PrayerTimer.clock(np.duration))").font(.caption2.monospacedDigit())
                    HStack(spacing: 10) {
                        Button { model.remote(.back) } label: { Image(systemName: "gobackward") }
                        Button { model.remote(.toggle) } label: { Image(systemName: np.playing ? "pause.fill" : "play.fill") }
                        Button { model.remote(.forward) } label: { Image(systemName: "goforward") }
                    }
                    HStack(spacing: 10) {
                        Button("Slower") { model.remote(.slower) }
                        Text(String(format: "%.2g×", np.rate)).font(.caption2)
                        Button("Faster") { model.remote(.faster) }
                    }.font(.caption2)
                    if model.remoteFailed { Text("Your iPhone is not in reach.").font(.system(size: 10)).foregroundStyle(.red) }
                }
            } else {
                Text("Nothing is playing on your iPhone.").font(.footnote)
            }
        }
        .navigationTitle("Playing")
    }
}
