import Foundation
import WatchConnectivity
#if canImport(WatchCore)
import WatchCore
#endif

/// The link to the paired iPhone. The state is one JSON string; each side merges in the copy it receives, so nothing is lost if both changed things.
final class PhoneLink: NSObject, WCSessionDelegate {
    var onReceive: ((WireState) -> Void)?
    /// What is playing on the phone (nil when nothing is).
    var onNowPlaying: ((NowPlaying?) -> Void)?
    private var session: WCSession? { WCSession.isSupported() ? WCSession.default : nil }

    func activate() {
        guard let s = session else { return }
        s.delegate = self
        s.activate()
    }

    func send(_ state: WireState) {
        guard let s = session, s.activationState == .activated, let text = state.encoded() else { return }
        // the latest value for a phone that is not looking right now, and a queued copy so none is dropped
        try? s.updateApplicationContext(["wire": text])
    }

    /// A command for the phone's player. It needs the phone to be reachable now; a stale command later would be worse than none.
    func send(_ command: RemoteCommand, failed: @escaping () -> Void) {
        guard let s = session, s.activationState == .activated, s.isReachable else { failed(); return }
        s.sendMessage(["cmd": command.rawValue], replyHandler: nil) { _ in failed() }
    }

    private func take(_ context: [String: Any]) {
        if let text = context["wire"] as? String, let w = WireState.decode(text) { onReceive?(w) }
        if let np = context["np"] as? String { onNowPlaying?(NowPlaying.decode(np)) }
    }

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        if activationState == .activated { take(session.receivedApplicationContext) }
    }

    func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
        take(applicationContext)
    }

    func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
        if let text = userInfo["wire"] as? String, let w = WireState.decode(text) { onReceive?(w) }
    }
}
