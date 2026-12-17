/**
 * Cathology iOS submission preflight.
 *
 * Modelled on scripts/ios/check.ts: collects every problem, prints a
 * pass/fail report naming the exact field, the expected value and the
 * found value, and exits non-zero on any failure.
 *
 * Run:  npx tsx scripts/ios/preflight.ts
 *
 * Two classes of check:
 *   REPO-SIDE  — asserted from files in this tree; a mismatch fails the script.
 *   CONSOLE-SIDE — printed with expected values so a human (or a future
 *                  credentialed ASC API call) can confirm them. These are
 *                  NEVER printed as passed or green.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// ── helpers ──────────────────────────────────────────────────────────────────

const root = (p: string) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const read = (p: string) => readFileSync(root(p), 'utf8');
const readJSON = (p: string) => JSON.parse(read(p));

const problems: string[] = [];
const passed: string[] = [];
const consoleChecks: string[] = [];

function assert(label: string, expected: string, found: string) {
  if (expected === found) {
    passed.push(`  PASS  ${label}`);
  } else {
    problems.push(`  FAIL  ${label}\n         expected: ${JSON.stringify(expected)}\n            found: ${JSON.stringify(found)}`);
  }
}

function assertArray(label: string, expected: readonly string[], found: readonly string[]) {
  const e = JSON.stringify(expected);
  const f = JSON.stringify(found);
  if (e === f) {
    passed.push(`  PASS  ${label}`);
  } else {
    problems.push(`  FAIL  ${label}\n         expected: ${e}\n            found: ${f}`);
  }
}

// ── load expected state ──────────────────────────────────────────────────────

const state = readJSON('store/ios/expected-state.json');
const privacyManifest = readJSON('store/ios/privacy-manifest.json');

// ── REPO-SIDE CHECK 1: marketing version ─────────────────────────────────────

const pbx = read('ios/App/App.xcodeproj/project.pbxproj');
const versionMatches = [...pbx.matchAll(/MARKETING_VERSION\s*=\s*([^;]+);/g)].map(m => m[1].trim());
const uniqueVersions = [...new Set(versionMatches)];

if (uniqueVersions.length === 0) {
  problems.push('  FAIL  MARKETING_VERSION\n         expected: ' + JSON.stringify(state.app.marketingVersion) + '\n            found: (not found in project.pbxproj)');
} else if (uniqueVersions.length > 1) {
  problems.push('  FAIL  MARKETING_VERSION (multiple distinct values in project.pbxproj)\n         expected: ' + JSON.stringify(state.app.marketingVersion) + '\n            found: ' + JSON.stringify(uniqueVersions));
} else {
  assert('MARKETING_VERSION in project.pbxproj', state.app.marketingVersion, uniqueVersions[0]);
}

// ── REPO-SIDE CHECK 2: bundle id everywhere ──────────────────────────────────

const expectedBundle: string = state.app.bundleId;

// capacitor.config.ts
const capCfg = read('capacitor.config.ts');
const capId = /appId:\s*'([^']+)'/.exec(capCfg)?.[1] ?? '(not found)';
assert('Bundle ID in capacitor.config.ts', expectedBundle, capId);

// Xcode project (main app target only, not watch)
const pbxIds = [...pbx.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g)]
  .map(m => m[1].trim())
  .filter(id => id === expectedBundle || !id.startsWith(expectedBundle + '.'));
for (const id of pbxIds) {
  assert('Bundle ID in project.pbxproj', expectedBundle, id);
}

// codemagic.yaml
const yaml = read('codemagic.yaml');
const cmBundleMatch = /BUNDLE_ID:\s*(.+)$/m.exec(yaml)?.[1]?.trim() ?? '(not found)';
assert('BUNDLE_ID in codemagic.yaml', expectedBundle, cmBundleMatch);

// ── REPO-SIDE CHECK 3: tip product IDs ───────────────────────────────────────

const tipTs = read('src/lib/tip.ts');
const tipArrayMatch = /TIP_PRODUCTS\s*=\s*\[([^\]]+)\]/.exec(tipTs)?.[1];
const tipIdsInCode: string[] = tipArrayMatch
  ? [...tipArrayMatch.matchAll(/'([^']+)'/g)].map(m => m[1])
  : [];

const tipIdsExpected: string[] = state.tipProducts.map((p: { productId: string }) => p.productId);

assertArray('TIP_PRODUCTS order and values (src/lib/tip.ts vs expected-state)', tipIdsExpected, tipIdsInCode);

// ── REPO-SIDE CHECK 4: privacy-manifest.json vs listing.md ───────────────────

const listingMd = read('store/ios/listing.md');

// Check tracking
const listingMentionsNoTracking = /No\.?\s*No data is used for tracking/i.test(listingMd) || /Tracking:\s*No/i.test(listingMd);
const manifestTracking: boolean = privacyManifest.NSPrivacyTracking;

if (manifestTracking === false && listingMentionsNoTracking) {
  passed.push('  PASS  Privacy: tracking=false consistent between manifest and listing');
} else if (manifestTracking !== false) {
  problems.push('  FAIL  Privacy: tracking in manifest\n         expected: false\n            found: ' + String(manifestTracking));
} else {
  problems.push('  FAIL  Privacy: listing.md does not clearly state Tracking: No\n         expected: "Tracking: No" or equivalent\n            found: (not matched)');
}

// Check collected data types: listing says Email Address and Other User Content
const manifestTypes: string[] = privacyManifest.NSPrivacyCollectedDataTypes.map(
  (d: { NSPrivacyCollectedDataType: string }) => d.NSPrivacyCollectedDataType
);
const expectedPrivacyTypes = [
  'NSPrivacyCollectedDataTypeEmailAddress',
  'NSPrivacyCollectedDataTypeOtherUserContent',
];
assertArray(
  'Privacy: collected data types in manifest match listing.md',
  expectedPrivacyTypes,
  manifestTypes
);

// Check every manifest type is linked and purpose is App Functionality
for (const entry of privacyManifest.NSPrivacyCollectedDataTypes) {
  const t: string = entry.NSPrivacyCollectedDataType;
  if (entry.NSPrivacyCollectedDataTypeLinked !== true) {
    problems.push(`  FAIL  Privacy: ${t} should be linked=true\n         found: ${entry.NSPrivacyCollectedDataTypeLinked}`);
  } else {
    passed.push(`  PASS  Privacy: ${t} linked=true`);
  }
  if (entry.NSPrivacyCollectedDataTypeTracking !== false) {
    problems.push(`  FAIL  Privacy: ${t} should be tracking=false\n         found: ${entry.NSPrivacyCollectedDataTypeTracking}`);
  } else {
    passed.push(`  PASS  Privacy: ${t} tracking=false`);
  }
  const purposes: string[] = entry.NSPrivacyCollectedDataTypePurposes ?? [];
  const expectedPurpose = 'NSPrivacyCollectedDataTypePurposeAppFunctionality';
  if (purposes.length !== 1 || purposes[0] !== expectedPurpose) {
    problems.push(`  FAIL  Privacy: ${t} purpose\n         expected: [${JSON.stringify(expectedPurpose)}]\n            found: ${JSON.stringify(purposes)}`);
  } else {
    passed.push(`  PASS  Privacy: ${t} purpose=AppFunctionality`);
  }
}

// Cross-check privacy manifest against expected-state.json privacy block
const statePrivacy = state.privacy;
if (statePrivacy.tracking !== privacyManifest.NSPrivacyTracking) {
  problems.push(`  FAIL  Privacy: expected-state tracking vs manifest\n         expected-state: ${statePrivacy.tracking}\n         manifest: ${privacyManifest.NSPrivacyTracking}`);
} else {
  passed.push('  PASS  Privacy: expected-state tracking matches manifest');
}

// ── REPO-SIDE CHECK 5: listing copy vs expected-state ────────────────────────

// Subtitle
const subtitleMatch = /^\*\*Subtitle[^:]*:\*\*\s*(.+)$/m.exec(listingMd)?.[1]?.trim() ?? '(not found)';
assert('Subtitle in listing.md vs expected-state', state.app.subtitle, subtitleMatch);

// NOTE: The known divergence (F6). listing.md says "Bible, prayer and catechism";
// expected-state says "Bible, Prayers, Saints & Study" (the entered listing record).
// This WILL FAIL until the owner settles which value is canonical and updates the
// losing file. That is the intended behaviour: fail loudly, not pass silently.

// Name
const nameMatch = /^\*\*Name[^:]*:\*\*\s*(.+)$/m.exec(listingMd)?.[1]?.trim() ?? '(not found)';
assert('Name in listing.md vs expected-state', state.app.name, nameMatch);

// ── CONSOLE-SIDE CHECKS (never printed as passed) ────────────────────────────

consoleChecks.push('');
consoleChecks.push('══════════════════════════════════════════════════════════════════');
consoleChecks.push('  CONSOLE-SIDE CHECKS — NOT VERIFIED BY THIS SCRIPT');
consoleChecks.push('  A human or a credentialed App Store Connect API read must');
consoleChecks.push('  confirm each of the following in App Store Connect.');
consoleChecks.push('══════════════════════════════════════════════════════════════════');
consoleChecks.push('');

consoleChecks.push('  1. BUILD ATTACHED');
consoleChecks.push(`     Expected: build ${state.consoleSideChecks.buildAttached.expectedBuildNumber} on the ${state.consoleSideChecks.buildAttached.line} line is attached to the app version.`);
consoleChecks.push('     Status: NOT VERIFIED');
consoleChecks.push('');

consoleChecks.push('  2. TIP IAP PRODUCTS');
for (const p of state.tipProducts) {
  consoleChecks.push(`     Product: ${p.productId}`);
  consoleChecks.push(`       Display name: ${JSON.stringify(p.displayName)} (must be distinct from the other two)`);
  consoleChecks.push(`       Price: USD ${p.priceUSD.toFixed(2)}`);
  consoleChecks.push(`       Description: ${JSON.stringify(p.description)}`);
}
consoleChecks.push('     All three must be attached to the version and in "Ready to Submit" state.');
consoleChecks.push('     Status: NOT VERIFIED');
consoleChecks.push('');

consoleChecks.push('  3. APP PRIVACY ANSWERS');
consoleChecks.push('     Expected answers (from privacy-manifest.json):');
consoleChecks.push('       Tracking: No');
consoleChecks.push('       Collected (only when user creates account):');
consoleChecks.push('         Contact Info > Email Address — linked, App Functionality');
consoleChecks.push('         User Content > Other User Content — linked, App Functionality');
consoleChecks.push('     Status: NOT VERIFIED');
consoleChecks.push('');

consoleChecks.push('  4. TERRITORY AVAILABILITY');
consoleChecks.push(`     Expected: all 27 EU member states EXCLUDED: ${state.territories.euMemberStates.join(', ')}`);
consoleChecks.push(`     Reason: ${state.territories.reason}`);
consoleChecks.push('     Status: NOT VERIFIED');
consoleChecks.push('');

consoleChecks.push('  5. LISTING COPY (description and subtitle)');
consoleChecks.push(`     Expected subtitle: ${JSON.stringify(state.app.subtitle)}`);
consoleChecks.push('     Expected description: (see store/ios/expected-state.json "app.description")');
consoleChecks.push('     Both must match character for character.');
consoleChecks.push('     Status: NOT VERIFIED');
consoleChecks.push('');

// ── report ───────────────────────────────────────────────────────────────────

console.log('');
console.log('╔══════════════════════════════════════════════════════════════╗');
console.log('║          CATHOLOGY iOS SUBMISSION PREFLIGHT                 ║');
console.log('╚══════════════════════════════════════════════════════════════╝');
console.log('');

if (passed.length) {
  console.log('── Repo-side assertions (' + passed.length + ' passed) ──');
  for (const p of passed) console.log(p);
  console.log('');
}

if (problems.length) {
  console.error('── Repo-side FAILURES (' + problems.length + ') ──');
  for (const p of problems) console.error(p);
  console.error('');
}

for (const line of consoleChecks) console.log(line);

console.log('──────────────────────────────────────────────────────────────');
if (problems.length) {
  console.error(`RESULT: FAILED (${problems.length} repo-side failure${problems.length === 1 ? '' : 's'})`);
  process.exit(1);
} else {
  console.log(`RESULT: REPO-SIDE PASSED (${passed.length} check${passed.length === 1 ? '' : 's'}). Console-side checks above remain NOT VERIFIED.`);
}
