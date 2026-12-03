import Foundation
import Capacitor
import WatchConnectivity

/**
 * The phone's end of the link to the Apple Watch app. The shared state is one JSON string (the watch app's WireState, version 1).
 * The web app builds it and merges the copy it receives; this plugin only carries the text, and keeps nothing.
 *
 *   isPaired()          -> { paired, installed }
 *   send({ wire })      -> hands the latest state to the watch (applicationContext: the newest value wins, delivered when the watch next wakes)
 *   latest()            -> { wire } the last state the watch sent, or null
 *   event "watchState"  -> { wire } whenever the watch sends one
 *
 * On an iPhone with no watch, or a build with no watch app, every call answers quietly with nothing to do.
 */
@objc(WatchLinkPlugin)
public class WatchLinkPlugin: CAPPlugin, CAPBridgedPlugin, WCSessionDelegate {
    public let identifier = "WatchLinkPlugin"
    public let jsName = "WatchLink"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isPaired", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "send", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "latest", returnType: CAPPluginReturnPromise)
    ]

    private var session: WCSession? { WCSession.isSupported() ? WCSession.default : nil }

    override public func load() {
        guard let s = session else { return }
        s.delegate = self
        s.activate()
    }

    @objc func isPaired(_ call: CAPPluginCall) {
        guard let s = session else { call.resolve(["paired": false, "installed": false]); return }
        call.resolve(["paired": s.isPaired, "installed": s.isWatchAppInstalled])
    }

    @objc func send(_ call: CAPPluginCall) {
        guard let wire = call.getString("wire") else { call.reject("wire is required"); return }
        guard let s = session, s.activationState == .activated, s.isPaired, s.isWatchAppInstalled else { call.resolve(["sent": false]); return }
        do {
            try s.updateApplicationContext(["wire": wire])
            call.resolve(["sent": true])
        } catch {
            call.resolve(["sent": false])
        }
    }

    @objc func latest(_ call: CAPPluginCall) {
        if let s = session, let text = s.receivedApplicationContext["wire"] as? String { call.resolve(["wire": text]) } else { call.resolve(["wire": NSNull()]) }
    }

    private func deliver(_ text: String) {
        notifyListeners("watchState", data: ["wire": text], retainUntilConsumed: true)
    }

    // MARK: WCSessionDelegate

    public func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        if activationState == .activated, let text = session.receivedApplicationContext["wire"] as? String { deliver(text) }
    }

    public func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
        if let text = applicationContext["wire"] as? String { deliver(text) }
    }

    public func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
        if let text = userInfo["wire"] as? String { deliver(text) }
    }

    public func sessionDidBecomeInactive(_ session: WCSession) {}

    public func sessionDidDeactivate(_ session: WCSession) {
        // a different watch was paired: start listening to it
        session.activate()
    }
}
