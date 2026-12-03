// Fails the iOS build early if the Xcode project, the Capacitor config and the store assets disagree.
//   npx tsx scripts/ios/check.ts
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (p: string) => readFileSync(fileURLToPath(new URL(`../../${p}`, import.meta.url)), 'utf8');
const problems: string[] = [];
const cfg = /appId:\s*'([^']+)'/.exec(read('capacitor.config.ts'))?.[1];
const pbx = read('ios/App/App.xcodeproj/project.pbxproj');
const ids = [...pbx.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g)].map((m) => m[1].trim());
if (!cfg) problems.push('capacitor.config.ts has no appId');
if (!ids.length || ids.some((i) => i !== cfg)) problems.push(`bundle id mismatch: capacitor.config.ts says ${cfg}, the Xcode project says ${ids.join(', ')}`);
const yaml = read('codemagic.yaml');
if (!new RegExp(`bundle_identifier:\\s*${cfg?.replace(/\./g, '\\.')}\\s*$`, 'm').test(yaml)) problems.push(`codemagic.yaml bundle_identifier is not ${cfg}`);
const plist = read('ios/App/App/Info.plist');
if (!/ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/.test(plist)) problems.push('Info.plist is missing ITSAppUsesNonExemptEncryption=false (the app only uses Apple’s built-in HTTPS)');
const icon = fileURLToPath(new URL('../../ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', import.meta.url));
if (!existsSync(icon)) problems.push('the 1024 app icon is missing');
else { const d = readFileSync(icon); const w = d.readUInt32BE(16), h = d.readUInt32BE(20), colour = d[25]; if (w !== 1024 || h !== 1024) problems.push(`app icon is ${w}x${h}, must be 1024x1024`); if (colour === 6 || colour === 4) problems.push('app icon has an alpha channel; App Store Connect rejects it'); }
if (!existsSync(fileURLToPath(new URL('../../ios/App/App/App.entitlements', import.meta.url)))) problems.push('ios/App/App/App.entitlements is missing (the Sign in with Apple entitlement)');
else if (!read('ios/App/App/App.entitlements').includes('com.apple.developer.applesignin')) problems.push('App.entitlements does not carry the Sign in with Apple entitlement (com.apple.developer.applesignin)');
if (!pbx.includes('CODE_SIGN_ENTITLEMENTS = App/App.entitlements')) problems.push('the Xcode project does not wire App.entitlements (CODE_SIGN_ENTITLEMENTS)');
// the watch app: it must name this app as its companion, have its icon, its data and the script that adds it to the project
const watchPlist = read('watch/apple/CathologyWatch/Info.plist');
if (!new RegExp(`WKCompanionAppBundleIdentifier</key>\\s*<string>${cfg?.replace(/\./g, '\\.')}</string>`).test(watchPlist)) problems.push(`the watch Info.plist does not name ${cfg} as its companion app (WKCompanionAppBundleIdentifier)`);
if (!existsSync(fileURLToPath(new URL('../../watch/apple/CathologyWatch/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png', import.meta.url)))) problems.push('the watch app icon is missing');
if (!existsSync(fileURLToPath(new URL('../../watch/data/manifest.json', import.meta.url)))) problems.push('watch/data is missing: run npx tsx scripts/watch/build.ts');
if (!/add_watch_target\.rb/.test(yaml)) problems.push('codemagic.yaml does not run scripts/ios/add_watch_target.rb');
if (problems.length) { console.error('iOS check failed:\n - ' + problems.join('\n - ')); process.exit(1); }
console.log(`iOS check passed (bundle id ${cfg}).`);
