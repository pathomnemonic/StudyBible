import UIKit
import Capacitor

/// UIScene lifecycle.
///
/// Capacitor 7 does not ship a SceneDelegateProxy (that arrived in Capacitor
/// 8.5), so the scene events Capacitor cares about — URL opens and universal
/// links — are forwarded to the framework's own ApplicationDelegateProxy, the
/// same object the AppDelegate forwarded to before scenes were adopted. That
/// keeps the .capacitorOpenURL / .capacitorOpenUniversalLink notifications,
/// the Cordova CDVPluginHandleOpenURL notification, and
/// ApplicationDelegateProxy.lastURL behaving exactly as they did on the
/// AppDelegate path.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {

    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = CAPBridgeViewController()
        window?.makeKeyAndVisible()

        // Forward whatever the scene was created with, mirroring the calls
        // UIKit used to deliver to the AppDelegate.
        for urlContext in connectionOptions.urlContexts {
            _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, open: urlContext.url, options: [:])
        }
        for userActivity in connectionOptions.userActivities {
            _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
        }
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        for urlContext in URLContexts {
            _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, open: urlContext.url, options: [:])
        }
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
    }

}
