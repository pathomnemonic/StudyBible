import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('the iOS build setup', () => {
  const yaml = readFileSync('codemagic.yaml', 'utf8');
  it('passes its own consistency check (bundle id, icon, plist)', () => {
    expect(execFileSync('npx', ['tsx', 'scripts/ios/check.ts'], { encoding: 'utf8' })).toMatch(/iOS check passed \(bundle id com\.pathomnemonic\.cathology\)/);
  });
  it('wires the Sign in with Apple entitlement into the Xcode project', () => {
    const pbx = readFileSync('ios/App/App.xcodeproj/project.pbxproj', 'utf8');
    expect(pbx).toContain('CODE_SIGN_ENTITLEMENTS = App/App.entitlements');
    expect(readFileSync('ios/App/App/App.entitlements', 'utf8')).toContain('com.apple.developer.applesignin');
  });
  it('has an ios-release workflow that never starts by itself and never sends a build to App Review', () => {
    expect(yaml).toMatch(/^ {2}ios-release:/m);
    expect(yaml).not.toMatch(/^\s*triggering:/m);
    expect(yaml).toMatch(/submit_to_app_store:\s*false/);
    expect(yaml).toMatch(/submit_to_testflight:\s*true/);
    expect(yaml).toMatch(/--type IOS_APP_STORE/);   // every App ID (app, watch, complications) gets an App Store distribution profile
  });
  it('builds the store app with accounts on the shared Supabase project, no self-hosted server, and only the public key', () => {
    // accounts and sync were switched on for the store app in build 5 (on the one shared project); the self-hosted server is never looked for
    const ios = yaml.slice(yaml.indexOf('ios-release:'), yaml.indexOf('android-release:'));
    expect(ios).toMatch(/VITE_LOCAL_ONLY:\s*"1"/);
    expect(ios).not.toMatch(/VITE_API_BASE/);
    expect(ios).toMatch(/VITE_ACCOUNTS:\s*"1"/);
    expect(ios).toMatch(/VITE_SUPABASE_URL:\s*https:\/\/replaqmcwynrxclunkck\.supabase\.co\s/);
    expect(ios).toMatch(/VITE_SUPABASE_ANON_KEY:\s*sb_publishable_[A-Za-z0-9_-]{20,}\s/);
    // a secret key (sb_secret_…, or a service-role JWT) must never be in a file that ships to the app
    expect(yaml).not.toMatch(/sb_secret_|service_role/);
  });
});
