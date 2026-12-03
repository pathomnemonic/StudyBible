// swift-tools-version:5.9
import PackageDescription

// WatchCore: the logic of the Cathology watch app, with no UI and nothing Apple-only, so it builds and is tested anywhere Swift runs (including Linux).
// The SwiftUI app in ../CathologyWatch uses it; the Xcode project gets it from the folder, see ../../scripts/ios/add_watch_target.rb.
let package = Package(
    name: "WatchCore",
    platforms: [.watchOS(.v9), .iOS(.v15), .macOS(.v12)],
    products: [.library(name: "WatchCore", targets: ["WatchCore"])],
    targets: [
        .target(name: "WatchCore"),
        // compiles against the public API only, the way the app and the complications use it
        .executableTarget(name: "ApiCheck", dependencies: ["WatchCore"]),
        .testTarget(name: "WatchCoreTests", dependencies: ["WatchCore"]),
    ]
)
