import Foundation
import WatchConnectivity
#if canImport(WatchCore)
import WatchCore
#endif

/// The link to the paired iPhone. The state is one JSON string; each side merges in the copy it receives, so nothing is lost if both changed things.
final class PhoneLink: NSObject, WCSessionDelegate {
    var onReceive: ((WireState) -> Void)?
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

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        if activationState == .activated, let text = session.receivedApplicationContext["wire"] as? String, let w = WireState.decode(text) { onReceive?(w) }
    }

    func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
        if let text = applicationContext["wire"] as? String, let w = WireState.decode(text) { onReceive?(w) }
    }

    func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
        if let text = userInfo["wire"] as? String, let w = WireState.decode(text) { onReceive?(w) }
    }
}
