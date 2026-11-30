/**
 * The optional tip, the only money-related thing in the app: everything else is free, with no paywall, locked feature or paid tier.
 * It lives in Settings only.
 *
 * Where it goes depends on the platform (decided 30 November 2026):
 *  - the web app and the Android app: a plain link out to Ko-fi; nothing is sent from the app and nothing is tracked;
 *  - the iOS app: a tip jar of small consumable In-App Purchases (Apple's guideline 3.1.1 does not allow a link to an outside
 *    payment page there). A tip buys nothing and unlocks nothing.
 */
export const TIP_URL = 'https://ko-fi.com/pathomnemonic';

type Win = { Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string } };
const win = (): Win | undefined => (typeof window === 'undefined' ? undefined : (window as never));

/** 'store' inside the iOS app (In-App Purchase tip jar); 'link' everywhere else (Ko-fi). */
export function tipMode(w: Win | undefined = win()): 'store' | 'link' {
  try { return w?.Capacitor?.isNativePlatform?.() && w.Capacitor.getPlatform?.() === 'ios' ? 'store' : 'link'; } catch { return 'link'; }
}

/**
 * The iOS tip products: consumables, created in App Store Connect with exactly these ids (see docs/BUILD5_READER_AND_ICON.md).
 * Ordered smallest first; the app shows the names and localized prices that App Store Connect returns.
 */
export const TIP_PRODUCTS = ['com.pathomnemonic.cathology.tip.small', 'com.pathomnemonic.cathology.tip.medium', 'com.pathomnemonic.cathology.tip.large'] as const;

/** The promise that goes wherever the tip option appears (and on the About page). Keep the store description and the Ko-fi page saying the same thing. */
export const TIP_PROMISE = 'This is a not-for-profit project. Any tips are put back into keeping the app and site running (hosting and upkeep) and into helping other people find it. None of it is kept as profit.';
