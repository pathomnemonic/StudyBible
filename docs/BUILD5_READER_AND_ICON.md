# Build 5: the iPad reader and the app icon (30 November 2026)

## 1. Switching to the Bible was slow in the store app

**The diagnosis was confirmed by measurement, not only by reading.** A copy of the web build was put through the real `tools/native_slim.py`, served locally, and opened in a browser that Capacitor took for iOS (the WebKit message bridge present, so `isNativePlatform()` was true). Every request that fell through the loader to `pathomnemonic.github.io` was recorded. Opening a book in the old build:

| Opened | Fetched from the web every time the book opens |
|---|---|
| Douay-Rheims, John 6 | Haydock, Catena Aurea, à Lapide and Challoner on John; the library's Scripture index for John (together about 5 MB); WEB-C John (for borrowed footnotes); plus, on the first launch, the Bible in a Year list and the library index; two paintings |
| Douay-Rheims, Psalm 22 | the same commentaries and index for the Psalms, WEB-C Psalms, and a red-letter file that does not exist |
| NABRE, John 6 | the same, and a red-letter file that does not exist |

The book text itself was not the problem: the largest book in the binary (NABRE Psalms, 394 KB) parses in under 3 ms on the build machine, and each book is parsed once per session. So per-chapter text files and keeping parsed books in Dexie were **not** done. They would not remove the delay, and they would change the offline download format.

**What changed.**
- **Margin markers come from a precomputed index.** `public/data/density/<BOOK>.json` (73 files, 261 KB in all) holds the reader's counts for every chapter. It is built by `npx vite-node scripts/launch/make-density.ts`, using the app's own counting code, and ships in the store binary (`native_slim.py` does not drop it). `verseResourceCounts` reads the index and falls back to counting from the sources only on the web. In the store app without an index it draws no markers rather than downloading. `tests/density.test.ts` checks the index against a fresh count of every chapter, with and without Haydock, and checks that the reader asks for no commentary file.
- **Borrowed footnotes and red letters are used only if already on the device.** `src/lib/onDevice.ts` asks whether a data file is bundled or kept by an earlier download. In the store app, WEB-C's footnotes are borrowed only when WEB-C is on the device, and a red-letter file is fetched only when one exists. On the web nothing changes.
- **A loading state that looks like work.** The static "Loading John…" is replaced by chapter-shaped shimmering lines (the app's `.skeleton-list`, in a `.skeleton-chapter` variant). They appear only after 180 ms, so a book already in memory opens without a flash.

**Result, same probe, final build.** Psalm 22: no request to the web. John 6 (Douay-Rheims and NABRE): none from the reader. What remains are the two paintings, which load after the text, and the Bible in a Year list and library index on first launch, which come from app-wide components, not the reader. A side effect worth knowing: in the old store build with no network, John 6 showed 11 margin markers. It now shows 69, the same as the web.

**Not measured:** timing on a real iPad. The probe proves the downloads are gone; how much faster it feels on the device should be judged on build 5 itself.

**First-download size.** The reader is part of the app's first download, whose budget had 46 bytes left. The additions cost about 530 bytes. Making them load on demand did not help, because the study panel needs the same module, so something else had to move. The "Surprise me" button and command-palette entry had pulled every novena and a devotion set (about 33 KB) into the first download for one tap. They now load when pressed. The first download is about 27 KB under budget.

## 2. The app icon

PR #36 put the goldfield icon and seasonal switching in the repository. As Orion found, no build has been made since. The only change here is the cleanup:
- `store/ios/AppIcon/` (the old green cross set, used by nothing in the build) is removed;
- `scripts/launch/make-assets.mjs` no longer renders that set or the web icons. It rendered them on the old green tile, so running it would have put the old icon back. The icons are now the files PR #36 committed;
- `tests/launch.test.ts` and its size fixture check the icon Xcode actually builds (`ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png`: 1024 × 1024, no alpha), and `docs/IOS_BUILD.md` and `docs/LAUNCH.md` say where the icon lives.

Still green and not touched (Android and store graphics, outside this request): the Play Store icon (`store/android/play/play-store-icon-512.png`), the Android adaptive background layer in `store/android/res`, and the launch splash `store/splash-2732.png`.

## Starting build 5

`codemagic.yaml`'s `ios-release` has no trigger: it runs only when started by hand in Codemagic, from the branch chosen there. These changes are on `ccr-59fa9a7d-cl0z2v`. That branch contains the default branch, so it can be merged without conflicts, or build 5 can be started from it directly.
