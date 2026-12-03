import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { getSettings } from './store';

/**
 * A very short vibration for taps, only if the reader switched haptics on and the device supports it.
 * In the store apps this goes through @capacitor/haptics: navigator.vibrate does not exist in the
 * iOS web view, so the old path silently did nothing there. On the web it stays navigator.vibrate.
 */
export function buzz(ms = 8) {
  try {
    if (!getSettings().haptics) return;
    if (Capacitor.isNativePlatform()) {
      void Haptics.vibrate({ duration: ms }).catch(() => {});
      return;
    }
    if ('vibrate' in navigator) navigator.vibrate(ms);
  } catch {
    /* unsupported */
  }
}

export type ImpactFn = (style: ImpactStyle) => Promise<void>;

const defaultImpact: ImpactFn = async (style) => {
  await Haptics.impact({ style });
};

/**
 * One medium impact for a primary confirmation (a chapter marked read), under the same
 * opt-in settings switch as buzz. Native only, and a failure is swallowed: the haptic
 * decorates an action that has already happened and must never break it.
 */
export async function confirmHaptic(
  enabled: () => boolean = () => getSettings().haptics,
  isNative: () => boolean = () => Capacitor.isNativePlatform(),
  impactFn: ImpactFn = defaultImpact,
): Promise<void> {
  if (!enabled() || !isNative()) return;
  try {
    await impactFn(ImpactStyle.Medium);
  } catch {
    // best effort only
  }
}
