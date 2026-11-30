# Licensing decisions

**Rule:** a text is bundled only if its public-domain/open status was verified from the publisher's own statement *and* the underlying date/authorship makes sense. "Old", "free online", or "on a Catholic website" is not evidence.

| Item | Decision | Evidence |
|---|---|---|
| DRB 1899, Clementine Vulgate, Glossa (Migne 1880) | Bundled | eBible.org marks them Public Domain; publication dates 1599–1899 |
| WEB (Catholic) | Bundled, unaltered wording | Dedicated to the public domain by the translators; trademark note preserved |
| OpenBible cross references | Bundled with attribution | CC BY 4.0 |
| CCEL texts (NPNF/ANF 1880s–90s, Pusey 1838, Thorold 1896, Stanbrook 1921, Catena 1842) | Bundled | Each work's translator and print date recorded in `library/index.json` (`rightsEvidence`) |
| Brother Lawrence | Bundled, flagged | CCEL rights field "Public Domain"; translator/edition not identified |
| Peers (Dark Night), 1949 Imitation, Devout Life (CCEL) | **Not bundled** | Translation date/status unverified |
| Catechism text | Not bundled | © LEV/USCCB; only numbers and check phrases stored |
| RSV-2CE (Ignatius Bible) | **Bundled, licensed** | Included on the project owner's statement (Nov 2026) that permission has been obtained; licence reference still to be recorded in docs/RSV2CE.md. Text read from the owner's scan. |
| NABRE (New American Bible, Revised Edition) | **Bundled, licensed** | Included on the project owner's statement (Nov 2026) that official permission to include the NABRE has been obtained; the permission reference is still to be recorded here. © 2008, 1991, 1986, 1970 Confraternity of Christian Doctrine, Inc., Washington, DC. Text converted by `scripts/nabre/build.py` from the owner's Saint Benedict Press epub (translation and section headings only; footnotes, cross-references and introductions are not included). The attribution in `editions.json` follows the notice printed in that edition; confirm the exact wording against the permission letter. |
| Lectionary / NABRE / RSV-CE / NJB | Not bundled | Copyrighted |
| Bible in a Year, Word on Fire, Catholic Answers, Ascension | Metadata/links only | No reuse license |
| Traditional prayers (Our Father, Hail Mary, Memorare, …) | Bundled | Long-established traditional wording; ICEL liturgical texts excluded |

## Adding licensed content

1. Put the licensed file under `data/licensed/` (git-ignored) and add an adapter in `scripts/ingest/` that outputs the same pack shape.
2. Record `rights: "licensed"`, the license reference and permitted uses (offline? excerpt length?) in the registry; set `offlineAllowed` accordingly.
3. Do not commit it to a public repository unless the license allows redistribution.

## Attribution

Each edition's `attribution` string is displayed under every chapter; each study item shows its source and rights note; the Sources page lists everything.

## Round 2 additions
* Catena Aurea: CrossWire `Catena` module, `DistributionLicense=Public Domain` (checked at build time).
* Haydock Commentary: SermonIndex MyBible module, public domain (checked in module info).
* Extra library works: CCEL ThML volumes, each with translator and rights evidence in `data/registry/library.json`; John of the Cross (Peers), Devout Life and the 1949 Imitation are excluded.
* Summa Theologiae: index only (≤300-char snippets + link-out).
* Catholic Answers / Word on Fire / Ascension: link-only; CA's ToS forbid automated collection, so no crawl.

## Games artwork and fonts
| Item | Where | Licence |
| --- | --- | --- |
| Fluent UI Emoji, 3D style (Microsoft) | `public/arcade/3d` (resized to 176 px WebP) | MIT, © Microsoft Corporation. The licence text is kept in `public/arcade/LICENSE-fluent-emoji.txt` |
| Pixel sprites (22 small PNGs) | `public/arcade/pixel` | Made from the Fluent UI Emoji 3D images above (MIT): cropped, reduced to 32 px with a 20-colour palette. Same licence and notice |
| Noto Emoji Animation (Google) | `public/arcade/anim` (resized to 144 px, frames thinned) | CC BY 4.0, © Google. Credit shown on the Games page. https://googlefonts.github.io/noto-emoji-animation/ |
| Lilita One, Fredoka, Pixelify Sans (fonts) | npm `@fontsource/lilita-one`, `@fontsource-variable/fredoka`, `@fontsource/pixelify-sans` | SIL Open Font License 1.1 |
Fetched from `raw.githubusercontent.com/microsoft/fluentui-emoji` and `fonts.gstatic.com/s/e/notoemoji` on 2026-11-17. Both are redistributable with attribution; the images were only resized and re-encoded.

## Native plugin under a file-level copyleft licence

| What | Where | Licence |
|---|---|---|
| `@capgo/native-purchases` 7.19.3 (the iOS tip jar's In-App Purchase calls) | npm; iOS only (Android excludes it in `capacitor.config.ts`) | MPL-2.0. Used unmodified, so the only duty is that its source stays available, which it is (npm and github.com/Cap-go/capacitor-native-purchases). If its files are ever modified, the modified files must be published under MPL-2.0. |
