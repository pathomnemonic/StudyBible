# Check of the 29 November handoff (Cathology section)

Checked 30 November 2026 against `ccr-c086ddeb-igsukm` at `08952c05`. The handoff was compiled from audits of `36fe817a` (26 November). PRs #64 to #112 were merged after that audit, between 26 and 27 November. So every item was checked against the current code before anything was changed; none was taken as a confirmed bug on the strength of the panel alone. Items listed as blocked on the operator were not started.

## Verdicts

**Already fixed in the current code (no change needed).** Every item under "Trust and live classes", "Pages" and "Scripts, e2e, and tests" was found fixed, except those in the next table. Where it was checked, and the PR that fixed it:

| Area | Evidence in the code | PR |
|---|---|---|
| Live classes: room secret, presence, exam blanks, exam hand-in order, rejoin, race buttons | `src/live/crypt.ts` (room secret, opaque topic); `engine.ts` lastSeen on answer; `Screens.tsx` `save(null)`, `submit()` sends the last text answer before counting blanks | #78, #80, #84, #85 |
| Telemetry refusal honoured everywhere; hash routes reduced to the first path part | `src/lib/telemetry.ts` `coarseUrl`, `sanitize_properties` | #77, #107 |
| Feast card, Memento, ICS escape and byte folding, reminders (`showNotification`, NaN), wake lock, Passport id cut, offline plan `corrupt`, Goals week start, My Saints 29 February, Account hooks, widget plan, settings sanitising, Ash Wednesday rank, Day Card and Share downloads, compressed share codes, Mid-Pentecost (+24), Word journey and Tour editions, Tour step key, next-chapter skipping | each read in its file | #86 to #99 |
| Pages: Morning, Memorize, Crossword, Who Said and every daily replay (`markDailyDone` ignores practice and an existing result), reader scroll, history, prev/next, Today random verse, Listen plan day and Undo all, co-op Verbum, collection saves, Art Detective and Which Book at 0/0, export sets `lastBackup`, Share canvas, Settings search over `details.fold`, Plan page calendar days, the low cluster (Journal clear asks, My Audio remove clears progress and queue, Mass pages' Space key and dated keys pruned, Slow Bible jump follows the day, Year leap years, Cloister best, Verbum past midnight) | as above | #66, #79, #81, #83, #87 to #98 |
| Scripts and tests: Deep Waters import refuses an empty directory, audit gate per advisory and missing npm, run-all timeout, review hashes include context, wire and hover-only, graph `generated` date, NABRE test title, generator-drift test compares the whole file, verse-link "> = 0" assertions, worksheet check over every grade | each read in its file | #108 to #112 |

**Still open, and fixed here.**

| Item | What was wrong | Change |
|---|---|---|
| Pages: editions assumed non-empty | `loadEditions` accepted an `editions.json` with an empty list; the gate passed and pages read `editions[0].shortName` | the loader refuses an empty list with the existing "Scripture data is missing" message, which the gate shows; `tests/editionsEmpty.test.ts` |
| Export date in UTC | the Markdown export's "Exported" line used the UTC date | local date (`src/lib/day.ts`) |
| e2e: review step 16 depends on Romans 14 staying unverified | true, and it would break the moment the hand-off prompt for Romans 14 is done; the same held for the Go Further check's lesson | `e2e/lib/unverified.mjs` picks a still-unverified example from the shipped table; the Go Further check says plainly when its lesson no longer qualifies |
| Policy observation: `new URL(...).pathname` | confirmed: 18 scripts and 2 tests turn a module address into a file path that keeps `%20` for spaces and gives `/C:/…` on Windows | `fileURLToPath` throughout |

**Unverified items, now settled.**

| Item | Finding | Action |
|---|---|---|
| Chapter Companion "Key verses" in anchor numbering | already converted with `anchorToNative` | none. But the same panel's **"This chapter at Mass" list** compared the Lectionary's Hebrew-numbered citations directly with Vulgate chapters: on Vulgate Psalm 22 (Psalm 23) it listed the Masses of Psalm 22 in modern Bibles. It also dropped every citation form the parser refuses. It now reads citations through the readings page's own conversion (`massCites` in `src/liturgy/readings.ts`); `tests/chapterCompanion-mass.test.ts` |
| Matthew 17:14-15 "may arguably be exact" | Half right. Read in both texts: modern 17:14-15 is the Vulgate's 17:14. Modern 17:15 alone is half a Vulgate verse and stays inexact. But a passage covering both verses is exact, and the app said it was not. The same held for every two-into-one join (Acts 7:55-56, 2 Corinthians 13:12-13, Mark 4:40-41 …) and, in the reverse direction, for John 6 (Vulgate 6:51-59 back to modern 6:51-58) | `convertRef` treats a passage end that is the first or last verse of a verified group as exact (`startsGroup`/`endsGroup`, replacing the narrower `whole`); tests for whole, partial and single verses. One verse-link entry gained a link (2 Corinthians 13:11-12) |
| Replace restore spreads deletions without saying so | confirmed: a replace records everything absent from the backup as deleted, and the next sync deletes it on every other device | both confirmations (file and Drive) add that sentence when signed in to sync; the sentence loads on demand, outside the first download |
| Two sync backends, limits tested only on Supabase | The self-hosted server's clock cap and oversized-record refusal were tested; its 1,000-change cap was not. More important, **PR #106's two quota fixes had been made in the Supabase backend only**: the self-hosted server still stored a tombstone for a record it never held, counting against the 200,000-record allowance, and measured sizes in characters | `server/app.ts` now matches #106 (an unheld deletion is a no-op; sizes in bytes, an update replacing rather than adding its size); three server tests, two of which fail on the old code |
| sync-conflicts "deleted here, an older copy arrives" flaky | not reproduced: 15 consecutive runs of the three tombstone-dependent suites passed. The tombstone write starts in the delete's commit handler, before the test's next read can begin, and IndexedDB orders the two | none |
| Reader scroll restore (Compline and Morning pattern) | the reader part is fixed (#87); the compared pages do not exist | none |

**Policy observations "ready to check" (bundle 2 section 5).** Telemetry hash routes: handled, as above. Privacy page describing accounts in a build with accounts off: the page lists sync only when `accountsEnabled()`, and `docs/PRIVACY_AND_DATA.md` says accounts are off unless switched on; no change. Review decisions inside the Deep Waters build scripts: deliberate, each commented with review issue 26 and placed at the generator by PR #54; moving them into data would be a refactor that fixes no defect, so they were left. Path names: fixed, above. The minors-over-public-relays disclosure item is blocked on the operator and was not touched.

**Found while checking (not in the handoff).**
- `e2e/reader-companion.mjs` fails on the current code line, before and after these changes. Since the first commit the reader's Toolbox has been a drawer (`role="dialog"`). Step 4 looked only for dropdown-menu selectors, so it never ran. PR #112 rightly made a missing menu fail, and the check has failed since. The step now finds the drawer, checks it is on top, and checks Escape closes it. It passed twice.
- `scripts/versification/align.py` crashed when `--full` followed the chapter list, as its own usage line shows; flags are now accepted anywhere.

## Entry size

The unchanged code was 10 bytes under the 382 KB entry budget, so these changes had to come in at or under that. The two new sentences load on demand. The Mass matcher is loaded inside the effect that uses it. `startsGroup`/`endsGroup` replaced `whole` rather than adding to it. The result is 46 bytes under.

## Gates run on the final tree

`npm run typecheck`, `npm test` (212 files, 1,666 tests), `npm run data:validate`, `npx tsx scripts/versification/rebuild.ts --check`, `npm run build`, `npm run budget`, `node scripts/audit-gate.mjs` (0 failed, 2 waived, as before): all passed. Browser checks on a build of the final tree: review, gofurther, reader-companion (twice), collections, datahealth, library-p4, edition-verse, versenote, dataflow, readerbar, editionswitch, notfound passed. The full 52-check run, the accounts job and CI were not run or checked.

## 30 November: PR #113 merged for build 5

PR #113 (ccr-59fa9a7d-cl0z2v into the default branch ccr-c086ddeb-igsukm) was merged at head 891170b7 after all 16 checks passed
(sweep-full, about 90 minutes, was not waited for). Default branch head: 1eb4cffa. On the merged tree: npm ci, typecheck and npm test
(213 files, 1,677 tests) pass. Codemagic was not started; Orion triggers build 5.

CI failures fixed on the way, none caused by the build 5 changes except the first:
- secrets: gitleaks flagged the Supabase publishable key in codemagic.yaml (public by design). .gitleaks.toml allows only sb_publishable_.
- accounts e2e: still answered the browser confirm box; Sign out has asked in the page since 20a881e9.
- recovery e2e: raced the service worker refilling a precache of the same name; now checks the seeded entry.
- sweep: needs 10 to 15 minutes, over the 10-minute per-check limit; the sweep alone now gets 25.
- pwa e2e: went offline before the service worker was active (fails on the old default branch too); now waits for ready.
- Basilion (app bug): the points count-up could show "+-1 points" on its first frame; progress clamped, tests/countUp.test.ts.

The com.pathomnemonic.cathology://auth redirect added on the server is harmless but unused: native Apple sign-in uses
signInWithIdToken, and the app registers no URL scheme.

## 30 November: build 5 archive failed (pods at iOS 14.0)

Codemagic build 6b0d60cf9491bc1049738c31 failed at "Build the signed .ipa" (exit 65): Xcode 27.2 refuses the pod targets'
IPHONEOS_DEPLOYMENT_TARGET 14.0 (supported range 15.0 and up). The podspecs say 14.0 and Capacitor's assertDeploymentTarget only
raises targets below 14.0, so `platform :ios, '15.0'` alone did not reach them. The Podfile's post_install now sets 15.0 on the Pods
project and every pod target. Checked with a real `pod install` (CocoaPods 1.17.0, Linux): without the hook 8 pod build
configurations stay at 14.0; with it all 14 are 15.0. `cap sync` rewrites only the capacitor_pods block, so the hook survives.
tests/tip.test.ts pins the hook and that no app target is below 15.
