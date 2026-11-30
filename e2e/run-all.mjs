// Runs every browser check the release depends on, one after another, and fails if any fails. Used by CI.
// Needs the built app served on http://localhost:4173 (npx vite preview --port 4173). offline.mjs and offlinepack.mjs start their own server on 4199.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { parseShard } from './lib/config.mjs';
const CHECKS = [
  'smoke', 'deepwaters', 'deepwaterslock', 'newroutes', 'notfound', 'versenote', 'xref', 'dataflow', 'parallel', 'crosslinks', 'passportgo', 'bigquestions',
  'deeplink', 'collections', 'review', 'datahealth', 'studytools', 'videoshorts', 'videoresume', 'offline', 'offlinepack', 'stalechunk', 'recovery', 'updatesafety', 'themeapplier', 'reader-companion', 'editionswitch', 'edition-verse', 'readerbar', 'a11y2', 'a11y3', 'a11y', 'profiles-nav', 'profiles-panel', 'study-tools', 'reader-position', 'reader-parallel', 'reader-about', 'reader-recent-pairs', 'library-p4', 'mediacontrols', 'learngames', 'gofurther', 'chant', 'transcript', 'scan', 'greek-editions', 'mediahost', 'mediahost-lifecycle', 'mediaaudit', 'overlap', 'behaviors', 'invariants-selftest', 'crawler-selftest', 'sweep',
  // added 29 Nov 2026: checks that existed but ran nowhere in CI. All pass against the built app. Left out on purpose: fit and todayfit (assert that the
  // Learn, Listen and Today screens never scroll on small phones, which is no longer true by design and varies with the day's text), combos, links,
  // monkey and verify (each runs longer than two and a half minutes), and the checks that start their own servers (coop, live, online, own, teach).
  'ask', 'bibletab', 'charades', 'continue', 'doctrine', 'dots', 'downloads', 'drawer', 'episodes', 'feast', 'foldflicker', 'games', 'games2', 'glossary', 'ideas1', 'kidmode',
  'media', 'mediafeed', 'mediasearch', 'memorize', 'net', 'overlays', 'plan', 'playlist', 'pray', 'present', 'print', 'printpages', 'pwa', 'readersettings', 'reflect',
  'rosaryresume', 'rsv2ce', 'scriptlink', 'sharelinks', 'studydepth', 'tabs', 'tabsrapid', 'today', 'tour', 'verbum', 'welcome', 'yearstats',
];
// SHARD=2/3 runs the second of three slices, so CI can run the checks in parallel jobs
let si, sn;
try { [si, sn] = parseShard(process.env.SHARD ?? '1/1'); } catch (e) { console.error(`FAIL runner configuration: ${e.message}`); process.exit(2); }
const missing = CHECKS.filter((c) => !existsSync(`e2e/${c}.mjs`));
if (missing.length) { console.error(`FAIL runner configuration: no such check file: ${missing.join(', ')}`); process.exit(2); }
const mine = CHECKS.filter((_, i) => i % sn === si - 1);
if (!mine.length) { console.error(`FAIL runner configuration: shard ${si}/${sn} selects no checks (there are ${CHECKS.length})`); process.exit(2); }
console.log(`runner configuration: shard ${si}/${sn} runs ${mine.length} of ${CHECKS.length} checks: ${mine.join(', ')}`);
const failed = [];
for (const c of mine) {
  const t = Date.now();
  // a check that hangs must not hang the whole run: ten minutes each, then it is killed and counted as failed. The sweep crawls 500 pages
  // and takes about 10 to 12 minutes on a CI runner (727 s on 30 November), so it alone gets 25.
  const minutes = c === 'sweep' ? 25 : 10;
  const r = spawnSync('node', [`e2e/${c}.mjs`], { stdio: 'inherit', timeout: minutes * 60 * 1000, env: c === 'sweep' ? { ...process.env, SWEEP_MODE: process.env.SWEEP_MODE ?? 'fast' } : process.env });
  const ok = r.status === 0;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${c} (${Math.round((Date.now() - t) / 1000)}s)${r.error?.code === 'ETIMEDOUT' ? ` — timed out after ${minutes} minutes` : ''}`);
  if (!ok) failed.push(c);
}
if (failed.length) { console.error('\nFailed: ' + failed.join(', ')); process.exit(1); }
console.log(`\nAll ${mine.length} browser checks in this shard passed.`);
