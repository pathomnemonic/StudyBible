# App Store Connect listing

**Name (30):** Cathology
**Subtitle (30):** Bible, prayer and catechism
**Category:** Education (secondary: Reference). **Age rating:** 4+ (no objectionable content; answer "None" to every question).
**Keywords (100):** catholic,bible,rosary,catechism,saints,prayer,mass readings,liturgy,rsv,douay,lent,advent,homily
**Promotional text (170):** A free Catholic companion that works offline: Scripture with the Fathers and the Catechism, daily Mass readings, the Rosary, and lessons for every grade.
**Description (4000):** the iOS build has optional accounts (build 5 on), so it has its own text:

> Cathology is a free Catholic companion that works offline, with no account needed.
>
> READ: the Bible in several translations, with the Church Fathers, the Catechism, cross-references and notes beside every verse.
> PRAY: the daily Mass readings, the Rosary bead by bead, the Liturgy of the Hours, examen, litanies and a prayer list.
> LEARN: a full catechism course for every grade, K to 12, and for adults, with teacher guides and slides. Saints, feasts, councils and doctrine by topic.
> PLAY: daily Catholic word, quote and map games with shareable results.
> YOURS: notes, highlights, journal and memorization stay on your device. No ads, no tracking, no analytics.
>
> Works offline. Backups are a file you keep. If you want your notes on more than one device, create a free account (email, or Sign in with Apple) and they sync; you can delete the account and its data in the app at any time.
>
> FREE AND NOT FOR PROFIT: everything in Cathology is free, with no paywalls and nothing locked. This is a not-for-profit project. Any tips are put back into keeping the app and site running (hosting and upkeep) and into helping other people find it. None of it is kept as profit.
**Support URL / Marketing URL / Privacy policy URL:** owner to fill (`/#/privacy`).
**Copyright:** the owner's name and year.

## App Privacy ("nutrition label")
Accounts are optional and on from build 5, so **"Data Not Collected" no longer applies.** Answer (as in `docs/LAUNCH.md`):
* **Contact Info → Email Address:** collected, linked to the user, purpose App Functionality. Only for someone who creates an account.
* **User Content → Other User Content** (notes, highlights, journal, plans and reading progress that the person chooses to sync): collected, linked to the user, purpose App Functionality.
* **Tracking: No.** No data is used for tracking, and no data is collected without an account. The store app sends no error reports or page counts (those run on the website only).

## In-App Purchases
Three consumable tips (Settings, "Leave a tip"); they buy nothing and unlock nothing. Product details in `docs/BUILD5_READER_AND_ICON.md`. Submit them with the version that carries build 5.

## Review notes (paste into "Notes")
No sign-in is needed: all Bible text, the Catechism index, lessons and prayers ship inside the app and work offline. An account is optional and only syncs the person's own notes between their devices (Settings, Account). It can be made with an email address or with Sign in with Apple, and it can be deleted inside the app (Account, "Delete my StudyBible account"), which removes the account and all its synced data. Demo account for review: **owner to create one and paste the email and password here.** The only purchases are optional tips in Settings ("Leave a tip"): three consumable In-App Purchases that unlock nothing; the app is fully free. Optional features (podcast search, word look-ups, maps, YouTube/Vimeo embeds) contact third-party services only when the user opens them; the in-app Privacy page lists each. The RSV Second Catholic Edition text is included with the rights holder's permission (owner to supply the licence reference if asked).

## Guideline 4.2 (minimum functionality)
Cathology is a full native-wrapped offline app with local storage, notifications-free reminders, share sheet and file export, not a website shortcut.

## Assets
The app icon is built into the app from `ios/App/App/Assets.xcassets/AppIcon.appiconset` (goldfield, 1024, opaque; App Store Connect takes it from the build); `screenshots/iphone-6.7-*.png` (1290×2796), `iphone-6.5-*.png` (1242×2688), `ipad-12.9-*.png` (2048×2732).
