import SwiftUI
#if canImport(WatchCore)
import WatchCore
#endif

@main
struct CathologyWatchApp: App {
    @StateObject private var model = AppModel()
    @StateObject private var audio = AudioStore()

    var body: some Scene {
        WindowGroup {
            HomeView()
                .environmentObject(model)
                .environmentObject(audio)
                .task { await model.start() }
        }
    }
}
