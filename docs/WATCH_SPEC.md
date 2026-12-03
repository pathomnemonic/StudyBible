# Cathology on the watch: spec

Goal: put as much of Cathology on the wrist as the format carries well, and stop where it starts to suffer. Built for Apple Watch and Wear OS; see `docs/WATCH_BUILD.md` for what exists and what is untested.

## Platforms and build

- **Apple Watch first**, as a native SwiftUI watchOS target inside the iOS Xcode project (`ios/`), built by the same Codemagic `ios-release` workflow. The Capacitor wrapper cannot run on a watch, so none of the web app ships there. A watch app is delivered with the iOS app, so it cannot be approved before it.
- **Wear OS too**, in Compose, as a standalone app under `watch/wear` (the owner chose both platforms). The feature list below is platform-neutral; Apple names are used for brevity. Wear OS has no Tiles and no phone sync yet.
- **Works alone.** The watch app runs without the phone nearby and without a network. The phone adds sync and handoff, never a requirement.

## The limits that decide what fits

| Limit | Rule used below |
|---|---|
| A screen holds about 200 characters comfortably (45 mm) | Text screens are capped near 40 words; longer text is split into pages, at most 3 per item |
| No typing | Input is taps, the Digital Crown, dictation (for short notes and intentions only) and haptics |
| Navigation | Two levels deep at most: a home list, then one screen or one short flow |
| Reading | No chapter reading, no long prose. Anything longer than the caps offers **Handoff** to open the same place on the iPhone |
| Size | Target under about 25 MB installed: text data only. Audio is optional and downloaded on demand |
| Interactions | Aim for 2 to 10 seconds, except the rosary, the Stations and timers, which are paced by the person |

Where an item would break these limits it is listed under "Past the edge", with what it is replaced by.

## What goes on the watch

### 1. Glance: complications, Smart Stack, always-on
- **Liturgical day:** day name and season colour (violet, white, red, green, rose).
- **Next feast or holy day:** days to go; next fast or abstinence day.
- **Saint of the day:** name only.
- **Streak:** the same "days read or prayed" the phone counts, with no loss framing (the app has no streak to lose).
- **Memento:** the optional Memento bar as a thin ring, if the person turned it on.
- **Next reminder:** the time of the next prayer reminder.

### 2. Today (the Today card, split into short screens)
Date and day name; Douay-Rheims verse (cut at a whole verse, as on the share cards); the date's saint or Father line **only if verified**; the question; Mass readings as citations only (the lectionary text is copyrighted); the feast note if there is one. Swipe between screens. A "Card" action sends today's picture card to the phone.

### 3. Prayer, counted and paced (the strongest wrist use)
- **Rosary:** weekday mysteries, a bead counter on tap or Crown with a haptic per bead and a stronger one per decade, resume where you stopped, optional prayer text one decade at a time from the app's prayer book. Holds counts and position only.
- **Divine Mercy Chaplet and other bead prayers** (Seven Sorrows, Franciscan Crown, Saint Michael) using the same counter.
- **Angelus, Regina Caeli and the Three O'Clock Hour:** timed with a bell-like haptic pattern at 6, 12 and 18 hours, then the short text.
- **Stations of the Cross:** 14 steps, one screen each (title, the scripture reference, a short line from the existing station text), a haptic between stations.
- **Everyday prayers:** the short ones from the prayer book (Our Father, Hail Mary, Glory Be, Memorare, Hail Holy Queen, Prayer to Saint Michael, Guardian Angel, Act of Contrition, grace before meals, morning offering, evening prayer). Existing text only; **no new prayer text is written for the watch.**
- **Novena tracker:** today's day of the novena, a tick, and the short day text if it fits within the caps.
- **Examination of conscience:** a checklist of the app's existing questions, ticked on the wrist and kept **on the watch only** (never synced, never counted).

### 4. Time with God: timers
- **Silence and Holy Hour timers** with a start and end haptic and optional interval chimes.
- **Lectio:** the day's verse, then a timed silence, then the question.
- **Fasting and abstinence day flag** in the Today header on the days that apply.

### 5. Reading and planning, as pointers
- **Today's Mass readings and tomorrow's**, as citations; Handoff opens the text on the phone.
- **Your reading plan today** (citation) with a "done" tap that updates the phone; **Bible in a Year** day and episode title.
- **Calendar glance:** the next seven days of feasts, memorials and fasts, with the weekday colour.
- **Prayer intentions:** a list you tick off; add one by dictation; shared with the phone's Intentions when synced.
- **Quick note by dictation:** saved to the phone's notes on sync (dictation only, capped at about 400 characters).

### 6. Learn in small bites
- **Verse review (memorize):** the due cards one at a time, Again and Good by tap, three or four per sitting.
- **Daily trivia (3 questions, multiple choice):** drawn from the app's checked questions.
- **Who Said It:** a saint line, pick one of three or four names. Only verified lines are used.
- **Which Book:** a short verse, pick the book.
- **Saint stories:** the saint's name, dates, patronage and the first 250 characters; Handoff for the rest.
- **Catechism paragraph by number or of the day:** the Digital Crown scrolls paragraph numbers; the first 300 characters are shown with Handoff for the rest. Paragraphs come from the phone on request, not bundled.
- **Daily Word cards** (when the social card flow is in use): today's card as a picture to send to the phone.

### 7. Audio
- **Remote control for what plays on the phone** (Bible in a Year, podcasts, chant, hymns): play, pause, skip, speed.
- **Standalone playback (permission pending, see `docs/WATCH_BUILD.md`; do not ship until Creedal agrees in writing): only the Rosary and the Divine Mercy Chaplet** (the Creedal recordings the app already uses), downloaded on demand and kept until deleted. Nothing else is downloadable. The Now Playing remote for the phone's audio is built for Apple Watch (not Wear OS).

### 8. Settings on the watch
Reminder times and which ones are on, haptic strength, season colour on or off, Rosary text on or off, Kid mode excluded entirely.

## Past the edge (left off, and why)

| Left off | Why | Instead |
|---|---|---|
| The reader, chapters, parallel and compare | Long text; reading a chapter on a wrist is the point where it starts to suffer | Handoff to the phone; the Today and plan screens point to it |
| Study tools, library, concordance, maps, timelines, lessons | Dense, many levels, lots of tapping | Not offered; the list of Handoff targets covers the common cases |
| Basilion, crosswords, word games | Need typing and larger boards | Not offered. Multiple-choice games are included |
| Search | Dictation search results are long | Dictated intentions and notes only |
| Accounts, sign-in, sync setup, Drive backup | A watch is a poor place to authenticate | Set up on the phone |
| Live classes | Needs a keyboard and a roster | Not offered |
| Tip link | Store rules not yet checked; not shown in native apps | Not shown |

## Data

- A script (modelled on `scripts/social/export.ts`, reusing its rules and the `src/lib/dayCard` content builder) writes one JSON file per liturgical day for about a year: day name and colour, verse text (public domain, cut at a whole verse), the saint line **only if verified**, the question, citations, feast and fast flags, saint of the day. About 1 KB per day.
- Static packs: prayer book, rosary mysteries, stations, novena days, examination questions, trivia, saint blurbs, memorize starter verses. All existing, already-licensed content; nothing generated. Estimated total under 5 MB.
- Refresh with each app release; the watch also fetches the next year's file from the app's site when online and keeps it.
- **Catechism paragraphs, saint stories beyond the blurb and any long text are not bundled**; they come from the phone over WatchConnectivity on request, or are fetched from the app's site and kept.

## Sync (second release)

The phone's database is the source of truth. A small set syncs over `WatchConnectivity`: reading plan done marks, memorize schedule, intentions, notes (watch to phone), reminder times (both ways), streak days. The examination of conscience and the Rosary position stay on the watch. No server and no account are involved.

## Privacy and money

- No analytics or error reports in the native apps; the store "Data Not Collected" answer holds. Notes and intentions never leave the person's own devices.
- Free, with no purchases. The not-for-profit wording stays in the phone app's About and Settings.
- HealthKit is not used in v1. (A "mindful minutes" write for timers could be offered later, but it adds a privacy label and a permission.)

## Phasing

1. **Today and complications:** data script, Today screens, complications, Smart Stack, reminders with haptics. Smallest shippable unit; proves the build.
2. **Prayer pack:** Rosary and other bead prayers, Angelus, Stations, prayer book, novena, timers, examination.
3. **Learn and plan:** verse review, trivia, Who Said It, Which Book, plan and Bible in a Year, calendar glance, intentions and dictated notes (needs sync).
4. **Phone link and audio:** WatchConnectivity sync, Handoff everywhere, Catechism by number, Now Playing remote.
5. **Wear OS** and optional standalone audio.

## Open questions for the owner

- Is Apple Watch alone enough for launch, or is Wear OS wanted at the same time?
- Is the prayer text on the watch acceptable (existing prayer book wording only)?
- Is dictation-to-notes acceptable given the on-device-only promise (it stays on the person's devices)?
- Should a watch version wait for the iOS app to be approved, or be built in parallel?

## Main risks

- **Native build without a Mac:** adding a watch target and building it on Codemagic needs scripted Xcode project work and cannot be tested here. This is the largest unknown.
- **Review:** the watch app cannot ship ahead of the iOS app.
- **Fit on the smallest case size:** line breaks in Catholic terms and long names need checks on a 41 mm and a 38 mm display.
