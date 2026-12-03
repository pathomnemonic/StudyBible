import SwiftUI
#if canImport(WatchCore)
import WatchCore
#endif

@main
struct CathologyWatchApp: App {
    @StateObject private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            HomeView()
                .environmentObject(model)
                .task { await model.start() }
        }
    }
}
