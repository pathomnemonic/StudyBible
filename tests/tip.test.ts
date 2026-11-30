// The tip (decided 30 November 2026): Settings only; Ko-fi on the web and Android; an In-App Purchase tip jar in the iOS app,
// which must never show the Ko-fi link (Apple guideline 3.1.1).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { TIP_PRODUCTS, TIP_URL, tipMode } from '../src/lib/tip';

const ios = { Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios' } };
const android = { Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' } };
afterEach(() => vi.unstubAllGlobals());

describe('the tip', () => {
  it('points at the one tip page, over https', () => { expect(TIP_URL).toBe('https://ko-fi.com/pathomnemonic'); });
  it('is a store tip jar in the iOS app and a Ko-fi link everywhere else', () => {
    expect(tipMode(ios)).toBe('store');
    expect(tipMode(android)).toBe('link');
    expect(tipMode({ Capacitor: { isNativePlatform: () => false, getPlatform: () => 'web' } })).toBe('link');
    expect(tipMode(undefined)).toBe('link');
    expect(tipMode({})).toBe('link');
  });
  it('the iOS card never renders the Ko-fi link; the Android and web card does', async () => {
    const { default: TipCard } = await import('../src/components/TipCard');
    vi.stubGlobal('window', ios);
    expect(renderToString(createElement(TipCard))).not.toContain('ko-fi');
    vi.stubGlobal('window', android);
    expect(renderToString(createElement(TipCard))).toContain(TIP_URL);
  });
  it('the tip products are three consumables named for this app, smallest first', () => {
    expect(TIP_PRODUCTS).toEqual(['com.pathomnemonic.cathology.tip.small', 'com.pathomnemonic.cathology.tip.medium', 'com.pathomnemonic.cathology.tip.large']);
  });
  it('the tip appears in Settings and nowhere else', () => {
    expect(readFileSync('src/pages/SettingsPage.tsx', 'utf8')).toContain('<TipCard />');
    for (const f of ['src/pages/TodayPage.tsx', 'src/pages/AboutPage.tsx', 'src/components/Shell.tsx']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/TipCard|TIP_URL/);
  });
  it('the purchase plugin reaches iOS only: Android gets exactly the plugins it had', () => {
    const cfg = readFileSync('capacitor.config.ts', 'utf8');
    expect(cfg).toMatch(/includePlugins: \['@capacitor-community\/apple-sign-in', 'capacitor-seasonal-icon'\]/);
    expect(readFileSync('ios/App/Podfile', 'utf8')).toMatch(/pod 'CapgoNativePurchases'/);
    expect(readFileSync('ios/App/Podfile', 'utf8')).toMatch(/platform :ios, '15\.0'/);
    // every pod target forced to 15.0 too: the podspecs say 14.0 and Xcode 27 refuses it (build 5 failed on this)
    expect(readFileSync('ios/App/Podfile', 'utf8')).toMatch(/post_install do \|installer\|[\s\S]*pods_project\.targets\.each[\s\S]*\['IPHONEOS_DEPLOYMENT_TARGET'\] = '15\.0'/);
    expect(readFileSync('ios/App/App.xcodeproj/project.pbxproj', 'utf8')).not.toMatch(/IPHONEOS_DEPLOYMENT_TARGET = 1[0-4]\./);
  });
});
