import SwiftUI
#if canImport(WatchCore)
import WatchCore
#endif

struct HomeView: View {
    @EnvironmentObject var model: AppModel

    var body: some View {
        NavigationStack {
            List {
                if let np = model.nowPlaying {
                    NavigationLink { RemoteView() } label: { row("Playing", "play.circle", np.title) }
                }
                NavigationLink { TodayView() } label: { row("Today", "sun.max", model.today?.name) }
                NavigationLink { PrayHome() } label: { row("Pray", "hands.sparkles", nil) }
                NavigationLink { TimeHome() } label: { row("Time with God", "timer", nil) }
                NavigationLink { LearnHome() } label: { row("Learn", "book", nil) }
                NavigationLink { PlanHome() } label: { row("Plan", "calendar", nil) }
                NavigationLink { SettingsView() } label: { row("Settings", "gearshape", nil) }
            }
            .navigationTitle("Cathology")
        }
    }

    private func row(_ title: String, _ icon: String, _ detail: String?) -> some View {
        HStack {
            Image(systemName: icon).foregroundStyle(model.settings.seasonColor ? (model.today?.liturgicalColor.color ?? .accentColor) : .accentColor)
            VStack(alignment: .leading, spacing: 1) {
                Text(title)
                if let d = detail { Text(d).font(.caption2).foregroundStyle(.secondary).lineLimit(2) }
            }
        }
    }
}
