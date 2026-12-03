import Foundation
import WatchKit
#if canImport(WatchCore)
import WatchCore
#endif

/// The taps felt on the wrist. Everything goes through here so the haptics can be switched off in Settings.
enum Haptics {
    static var enabled = true

    static func play(_ type: WKHapticType) {
        guard enabled else { return }
        WKInterfaceDevice.current().play(type)
    }

    static func bead(_ e: BeadEvent) {
        switch e {
        case .bead: play(.click)
        case .stepDone: play(.directionUp)
        case .decadeDone: play(.success)
        case .finished: play(.success)
        }
    }

    /// The Angelus bell: three strokes, three, three, then nine, with a pause between the groups.
    static func angelusBell() {
        guard enabled else { return }
        let groups = [3, 3, 3, 9]
        var t = 0.0
        for g in groups {
            for i in 0..<g { DispatchQueue.main.asyncAfter(deadline: .now() + t + Double(i) * 0.7) { WKInterfaceDevice.current().play(.notification) } }
            t += Double(g) * 0.7 + 1.8
        }
    }
}
