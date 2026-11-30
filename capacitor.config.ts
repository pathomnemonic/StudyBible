import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Wraps the built PWA (dist/) as a store app.  See docs/LAUNCH.md for the exact steps.
 * The app is fully offline-capable, so the wrapper ships the files inside the binary and never loads a remote site.
 */
const config: CapacitorConfig = {
  appId: 'com.pathomnemonic.cathology',
  appName: 'Cathology',
  webDir: 'dist',
  backgroundColor: '#0a0c1c',
  server: { androidScheme: 'https', iosScheme: 'app' },
  ios: { contentInset: 'always', backgroundColor: '#0a0c1c', limitsNavigationsToAppBoundDomains: false },
  // The in-app purchase plugin is for the iOS tip jar only; Android keeps the Ko-fi tip link, so the Google billing library is not added there.
  // includePlugins is the whole list Android gets: every plugin it had before the tip jar, and no more.
  android: { backgroundColor: '#0a0c1c', allowMixedContent: false, includePlugins: ['@capacitor-community/apple-sign-in', 'capacitor-seasonal-icon'] },
};
export default config;
