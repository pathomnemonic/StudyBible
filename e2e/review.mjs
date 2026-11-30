// Collection templates, the question inbox (look it up, mark answered), the weekly review, Sunday buttons on the readings page and the offline readiness card.
import { chromium } from 'playwright';
import { unverifiedPassage } from './lib/unverified.mjs';
const BASE = process.env.BASE ?? 'http://localhost:4173';
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 1300 } });
await ctx.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('sb:tour', '1'); localStorage.setItem('sb:setup', '2'); localStorage.setItem('sb:audienceAsked', '1'); sessionStorage.setItem('seeded', '1'); } });
const p = await ctx.newPage(); p.setDefaultTimeout(12000);
const fail = (m) => { console.error('FAIL', m); process.exit(1); };

// a question note, written directly in the database the way the editor does
await p.goto(`${BASE}/#/library`); await p.waitForTimeout(900);
await p.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open('studybible'); r.onsuccess = () => { const tx = r.result.transaction('notes', 'readwrite'); tx.objectStore('notes').add({ body: 'Why do Catholics confess to a priest?', kind: 'question', targets: [], tags: [], chapterKeys: [], createdAt: Date.now(), updatedAt: Date.now() }); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }; r.onerror = () => rej(r.error); }));
await p.reload(); await p.waitForTimeout(900);

// 1. template
await p.locator('[role=tab]', { hasText: /^Collections$/ }).first().click(); await p.waitForTimeout(400);
await p.locator('select[aria-label="Start from a template"]').selectOption({ label: 'Marian passages' }); await p.waitForTimeout(700);
await p.locator('a', { hasText: 'Marian passages' }).first().click(); await p.waitForSelector('.cp-list');
const items = await p.locator('.cp-item').count();
if (items !== 4) fail('the Marian template should hold 4 passages, got ' + items);
// tick one done
await p.locator('.cp-item input[type=checkbox]').first().click(); await p.waitForTimeout(900);
if (!/1 done/i.test(await p.locator('.collection-page').innerText())) fail('the done count should read "1 done"');

// 2. question inbox and weekly review
await p.goto(`${BASE}/#/library`); await p.waitForTimeout(700);
await p.locator('[role=tab]', { hasText: /^Review$/ }).first().click(); await p.waitForTimeout(500);
const rv = await p.locator('.page').innerText();
if (!/still open \(1\)/i.test(rv) || !/confess to a priest/.test(rv)) fail('the question should be listed as open: ' + rv.slice(0, 900));
if (!/1\s+question asked|\b1\b\s+question/.test(rv)) fail('the weekly review should count one question asked');
const href = await p.locator('a', { hasText: 'Look it up' }).first().getAttribute('href');
if (!/study\/ask\?q=Why/.test(href ?? '')) fail('Look it up should pre-fill the Catechism search: ' + href);
await p.locator('button', { hasText: 'Mark answered' }).first().click(); await p.waitForTimeout(500);
if (!/answered \(1\)/i.test(await p.locator('.page').innerText())) fail('the question should move to Answered');

// 3. Sunday buttons: from a Wednesday, Next Sunday lands on a Sunday after it
await p.goto(`${BASE}/#/pray/readings/2026-11-11`); await p.waitForTimeout(900);
await p.locator('button', { hasText: 'Next Sunday' }).click(); await p.waitForTimeout(500);
if (!/2026-11-15/.test(await p.evaluate(() => location.hash))) fail('Next Sunday from 2026-11-11 should be 2026-11-15, got ' + await p.evaluate(() => location.hash));
await p.locator('button', { hasText: 'Previous Sunday' }).click(); await p.waitForTimeout(500);
if (!/2026-11-08/.test(await p.evaluate(() => location.hash))) fail('Previous Sunday from a Sunday should be the week before');

// 4. offline readiness card exists and answers yes or not yet
await p.goto(`${BASE}/#/downloads`); await p.waitForTimeout(1200);
if (!/ready for a flight\? (yes|not yet)/i.test(await p.locator('.page').innerText())) fail('the offline readiness card should be on the Downloads page');
// 5. family sheet table cards
await p.goto(`${BASE}/#/family-sheet?d=2026-11-15`); await p.waitForTimeout(1500);
await p.locator('button', { hasText: 'Table cards' }).click(); await p.waitForTimeout(400);
if (!/Card 1 of \d+/.test(await p.locator('.fs-cards').innerText())) fail('the table cards should start at card 1');
await p.locator('button', { hasText: 'Next question' }).click(); await p.waitForTimeout(300);
if (!/Card 2 of/.test(await p.locator('.fs-cards').innerText())) fail('Next question should move to card 2');
// 6. book fingerprint
await p.goto(`${BASE}/#/study/fingerprint/ROM`); await p.waitForSelector('.fp-list li', { timeout: 30000 });
const fpText = (await p.locator('.page').innerText()).toLowerCase();
if (!/faith/.test(fpText) || !/what sets romans apart/.test(fpText)) fail('the Romans fingerprint should name faith and show the distinctive section');
// 7. ask the sources: Catechism and Scripture shown apart, each with its label
await p.goto(`${BASE}/#/study/ask-all?q=${encodeURIComponent('Why do Catholics baptize infants?')}`);
await p.waitForSelector('[aria-label="The Church’s teaching"]', { timeout: 30000 });
await p.waitForSelector('[aria-label="Scripture"] blockquote, [aria-label="Scripture"] .muted', { timeout: 60000 });
const ask = await p.locator('.ask-all').innerText();
if (!/Catechism of the Catholic Church/.test(ask)) fail('the Church’s teaching card should name the Catechism');
if (!/Bible text/.test(ask) || !/Writings in the library/.test(ask)) fail('every kind of source should be labelled');
if (!/Guided walks on this/.test(ask) || !/Why Baptize Infants/.test(ask)) fail('a baptism question should offer the infant baptism walk');
await p.locator('label', { hasText: 'Bible text' }).locator('input').uncheck(); await p.locator('label', { hasText: 'Fathers and saints' }).locator('input').uncheck(); await p.waitForTimeout(500);
if (await p.locator('[aria-label="Scripture"]').count() || await p.locator('[aria-label="The Fathers and saints"]').count()) fail('turned-off sources should not be shown');
if (!/src=ccc/.test(await p.evaluate(() => location.hash))) fail('the source choice should be in the address');
await p.locator('button', { hasText: 'Save this question' }).click(); await p.waitForTimeout(500);
if (!/Saved to your questions/.test(await p.locator('.ask-all').innerText())) fail('the question should be saved');
// 8. map of connections
await p.goto(`${BASE}/#/study/map?n=${encodeURIComponent('topic:eucharist')}&to=${encodeURIComponent('argument:real-presence')}`);
await p.waitForSelector('.concept-map .cm-group', { timeout: 30000 });
const map = await p.locator('.concept-map').innerText();
if (!/Bible chapters/.test(map)) fail('the Eucharist topic should list Bible chapters among its connections');
if (!/The Real Presence/.test(map)) fail('the chain from the Eucharist to the Real Presence argument should be shown');
await p.locator('.cm-group[open] button.linklike').first().click({ force: true }); await p.waitForTimeout(500);
if (!/n=/.test(await p.evaluate(() => location.hash))) fail('following a link should move the map to that thing');
// 9. pace a grade over the year
await p.goto(`${BASE}/#/study/curriculum/5/pacing`);
await p.waitForSelector('.cur-pacing [role=status]', { timeout: 30000 });
const pace = await p.locator('.cur-pacing').innerText();
if (!/\d+\s+lessons from/i.test(pace)) fail('the pacing page should say how many lessons it spreads and when they end: ' + pace.slice(0, 200));
if (!/Letter to families/.test(pace)) fail('each unit should offer a letter to families');
const rows0 = await p.locator('.cur-table tbody tr').count();
await p.locator('label.chip', { hasText: 'Thu' }).locator('input').check();
await p.waitForTimeout(300);
const rows1 = await p.locator('.cur-table tbody tr').count();
if (rows1 !== rows0) fail('the number of lessons should not change when a teaching day is added');
// 10. my notes on a lesson
await p.goto(`${BASE}/#/study/curriculum/5`); await p.waitForTimeout(1200);
const lessonHref = await p.locator('a[href*="/study/curriculum/5/"]:not([href$="/packet"]):not([href$="/pacing"])').first().getAttribute('href');
await p.goto(`${BASE}/${lessonHref}`); await p.waitForTimeout(1500);
const box = p.locator('textarea[aria-label="My notes on this lesson"]');
if (await box.count() === 0) { const t = p.locator('button, summary', { hasText: /teacher/i }).first(); if (await t.count()) await t.click().catch(() => {}); }
await box.waitFor({ timeout: 15000 });
await box.fill('Use the story of the lost sheep first.'); await p.locator('button', { hasText: 'Save my notes' }).click(); await p.waitForTimeout(500);
await p.goto(`${BASE}/#/library`); await p.waitForTimeout(900);
if (!/Use the story of the lost sheep first/.test(await p.locator('.page').innerText())) fail('my lesson notes should appear among my notes');
// 11. think it through (scripted tutor)
await p.goto(`${BASE}/#/study/tutor/real-presence`); await p.waitForSelector('.tutor textarea', { timeout: 20000 });
await p.locator('.tutor textarea').fill('I think it is a symbol.');
await p.locator('button', { hasText: 'Show me the first source' }).click(); await p.waitForTimeout(300);
if (!/Step 1 of/.test(await p.locator('.tutor').innerText())) fail('the tutor should move to step 1');
await p.locator('button', { hasText: 'Show the words themselves' }).click();
if (!(await p.locator('.tutor blockquote').count())) fail('the source words should be revealed on request');
for (let i = 0; i < 40; i++) { const next = p.locator('button', { hasText: /^(Next|Finish)$/ }); if (!(await next.count())) break; await next.first().click(); await p.waitForTimeout(80); }
if (!/the answer in brief/i.test(await p.locator('.tutor').innerText())) fail('the tutor should end with the answer in brief: ' + (await p.locator('.tutor').innerText()).slice(0, 300));
await p.locator('button', { hasText: 'Keep my answer as a note' }).click(); await p.waitForTimeout(400);
// the saved answer appears on the map once "include my notes" is on
await p.goto(`${BASE}/#/study/map?n=${encodeURIComponent('argument:real-presence')}`); await p.waitForSelector('.concept-map .cm-group', { timeout: 30000 });
await p.locator('label', { hasText: 'Include my notes' }).locator('input').check(); await p.waitForTimeout(600);
if (!/My notes/.test(await p.locator('.concept-map').innerText())) fail('a note saved from Think it through should join its argument on the map');
// 12. original language, word by word (Greek and Hebrew)
await p.goto(`${BASE}/#/study/interlinear/JHN/1`); await p.waitForSelector('.il-w', { timeout: 30000 });
if (!/Ἐν|ἐν/.test(await p.locator('.il-verse').first().innerText())) fail('John 1:1 should show the Greek words');
await p.locator('.il-w').first().click(); await p.waitForTimeout(300);
if (!/Grammar:/.test(await p.locator('.il-detail').innerText())) fail('tapping a word should show its grammar');
await p.goto(`${BASE}/#/study/interlinear/GEN/1`); await p.waitForSelector('.il-w', { timeout: 30000 });
if (await p.locator('.il-words[dir=rtl]').count() === 0) fail('Hebrew should be set right to left');
// 13. where the ancient texts differ
await p.goto(`${BASE}/#/study/variants`); await p.waitForSelector('.variants .card', { timeout: 30000 });
await p.locator('button', { hasText: 'the verse in three translations' }).first().click();
await p.waitForSelector('.var-compare dt', { timeout: 30000 });
if (await p.locator('.var-compare dt').count() < 2) fail('the verse should be shown in at least two translations');
// 14. the [[ picker suggests your notes by title and completes the link
await p.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open('studybible'); r.onsuccess = () => { const tx = r.result.transaction('notes', 'readwrite'); tx.objectStore('notes').add({ title: 'Bread of life', body: 'John 6', kind: 'note', targets: [], tags: [], chapterKeys: [], createdAt: Date.now(), updatedAt: Date.now() }); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }; r.onerror = () => rej(r.error); }));
await p.goto(`${BASE}/#/library`); await p.reload(); await p.waitForTimeout(1200);
await p.locator('button', { hasText: /^New note$/ }).first().click();
const ta = p.locator('textarea[aria-label="Note text"]'); await ta.waitFor({ timeout: 10000 });
await ta.click(); await ta.pressSequentially('See [[bre', { delay: 20 });
await p.locator('.note-link-picks button', { hasText: 'Bread of life' }).waitFor({ timeout: 10000 });
await p.locator('.note-link-picks button', { hasText: 'Bread of life' }).click();
if ((await ta.inputValue()) !== 'See [[Bread of life]]') fail('choosing a suggestion should complete the link, got: ' + await ta.inputValue());
await p.locator('button', { hasText: /^Cancel$/ }).first().click(); await p.waitForTimeout(300);
// 15. collections list: summary, search and a personal copy
await p.goto(`${BASE}/#/library`); await p.waitForTimeout(700);
await p.locator('[role=tab]', { hasText: /^Collections$/ }).first().click(); await p.waitForTimeout(500);
if (!/4 items, 1 done/i.test(await p.locator('.page').innerText())) fail('the Marian collection should read "4 items, 1 done": ' + (await p.locator('.page').innerText()).slice(0, 500));
await p.locator('button', { hasText: 'Duplicate' }).first().click(); await p.waitForTimeout(600);
if (!/Marian passages \(copy\)/i.test(await p.locator('.page').innerText())) fail('Duplicate should add a copy');
// 16. a reading plan made from a collection: one day per passage
await p.locator('a', { hasText: /^Marian passages$/ }).first().click(); await p.waitForSelector('.cp-list');
const originalCollectionUrl = p.url();
const beforePassageCount = await p.locator('.cp-list li').count();
// a passage in a chapter the shipped numbering table still lists as unverified (John 6 was the example until it was verified)
const held = unverifiedPassage([{ text: 'Romans 14:1-10', book: 'ROM', chapter: 14 }, { text: 'Micah 5:1-4', book: 'MIC', chapter: 5 }, { text: 'Wisdom 5:1-5', book: 'WIS', chapter: 5 }, { text: 'Haggai 1:1-6', book: 'HAG', chapter: 1 }, { text: 'Amos 6:1-7', book: 'AMO', chapter: 6 }]);
await p.locator('input[placeholder="John 6:51-58"]').fill(held.text);
await p.locator('.cp-add label').filter({ hasText: 'A passage or range' }).getByRole('button', { name: 'Add' }).click();
await p.getByText(/cannot be added automatically/i).waitFor();
if (await p.locator('.cp-list li').count() !== beforePassageCount) fail('an unverified English/KJV passage must not be added to an anchor-numbered collection');
await p.locator('button', { hasText: 'Make a reading plan' }).click(); await p.waitForTimeout(1200);
if (!/pray\/plans\/user/.test(await p.evaluate(() => location.hash))) fail('the plan should open at its own address, got ' + await p.evaluate(() => location.hash));
if (!/Marian passages/.test(await p.locator('.page').innerText())) fail('the plan should carry the collection name');
// An existing collection with an invalid anchor reference cannot create a reading plan.
const invalidCollectionId = await p.evaluate(async () => {
  const request = indexedDB.open('studybible');
  const db = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  const tx = db.transaction('collections', 'readwrite');
  const add = tx.objectStore('collections').add({ name: 'Invalid plan fixture', items: [{ type: 'passage', ref: 'JHN.99.99' }], createdAt: Date.now(), updatedAt: Date.now() });
  const id = await new Promise((resolve, reject) => { tx.oncomplete = () => resolve(add.result); tx.onerror = () => reject(tx.error); });
  db.close(); return id;
});
const plansBeforeInvalid = await p.evaluate(async () => {
  const request = indexedDB.open('studybible');
  const db = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  const tx = db.transaction('userPlans', 'readonly'); const count = await new Promise((resolve, reject) => { const q = tx.objectStore('userPlans').count(); q.onsuccess = () => resolve(q.result); q.onerror = () => reject(q.error); });
  db.close(); return count;
});
await p.goto(`${BASE}/#/collection/${invalidCollectionId}`);
await p.locator('button', { hasText: 'Make a reading plan' }).click();
await p.getByText(/cannot become a reading plan yet/i).waitFor();
if (/pray\/plans\/user/.test(await p.evaluate(() => location.hash))) fail('an invalid collection must not create a reading plan');
const plansAfterInvalid = await p.evaluate(async () => {
  const request = indexedDB.open('studybible');
  const db = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  const tx = db.transaction('userPlans', 'readonly'); const count = await new Promise((resolve, reject) => { const q = tx.objectStore('userPlans').count(); q.onsuccess = () => resolve(q.result); q.onerror = () => reject(q.error); });
  db.close(); return count;
});
if (plansAfterInvalid !== plansBeforeInvalid) fail('invalid collection references must not persist a reading plan');

// 17. a collection link from a saint page opens the saint inside the app, not a new tab
await p.goto(`${BASE}/#/study/saints/11-13`); await p.waitForTimeout(1500);
await p.locator('button', { hasText: '＋ Collection' }).first().click(); await p.waitForTimeout(400);
await p.locator('.modal button, [role=dialog] button', { hasText: /Marian passages \(copy\)/ }).first().click(); await p.waitForTimeout(600);
await p.goto(`${BASE}/#/library`); await p.waitForTimeout(600);
await p.locator('[role=tab]', { hasText: /^Collections$/ }).first().click(); await p.waitForTimeout(400);
await p.locator('a', { hasText: /Marian passages \(copy\)/ }).first().click(); await p.waitForSelector('.cp-list');
const orig = p.locator('a', { hasText: 'Open the original' }).last();
if ((await orig.getAttribute('target')) === '_blank') fail('the saint link should open inside the app');
await orig.click(); await p.waitForTimeout(800);
if (!/study\/saints\/11-13/.test(await p.evaluate(() => location.hash))) fail('the saint link should land on the saint page, got ' + await p.evaluate(() => location.hash));
// 18. data health check finds a collection item whose note is gone, and names the collection
await p.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open('studybible'); r.onsuccess = () => { const tx = r.result.transaction('collections', 'readwrite'); tx.objectStore('collections').add({ name: 'Health probe', items: [{ type: 'note', uid: 'does-not-exist', label: 'Vanished note' }], createdAt: Date.now(), updatedAt: Date.now() }); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }; r.onerror = () => rej(r.error); }));
await p.goto(`${BASE}/#/library?tab=export`); await p.reload(); await p.waitForTimeout(900);
await p.waitForSelector('[aria-label="Data health check"]', { timeout: 15000 });
await p.locator('button', { hasText: 'Run the check' }).click(); await p.waitForTimeout(600);
if (!/Health probe/.test(await p.locator('[aria-label="Data health check"]').innerText())) fail('the check should name the collection with the missing note');
// 19. tags on a collection show in the list and can be searched
await p.goto(`${BASE}/#/library`); await p.reload(); await p.waitForTimeout(900);
await p.locator('[role=tab]', { hasText: /^Collections$/ }).first().click(); await p.waitForTimeout(400);
await p.goto(originalCollectionUrl); await p.waitForSelector('.cp-list');
await p.locator('input[aria-label="Tags for this collection"]').fill('Advent, Mary'); await p.locator('input[aria-label="Collection name"]').click(); await p.waitForTimeout(700);
await p.goto(`${BASE}/#/library`); await p.reload(); await p.waitForTimeout(900);
await p.locator('[role=tab]', { hasText: /^Collections$/ }).first().click(); await p.waitForTimeout(500);
if (!/Advent, Mary/i.test(await p.locator('.page').innerText())) fail('the tags should show in the collections list');
// 20. profiles page lists the reviewed saints; a profile shows each fact with its source
await p.goto(`${BASE}/#/study/profiles`); await p.waitForSelector('.list a', { timeout: 20000 });
await p.locator('input[aria-label="Search profiles"]').fill('aquino'); await p.waitForTimeout(300);
await p.locator('.list a', { hasText: 'Thomas Aquinas' }).first().click(); await p.waitForTimeout(800);
const prof = await p.locator('.page').innerText();
if (!/Catholic Encyclopedia|Vatican|Scripture/i.test(prof) || !/What the sources say/i.test(prof)) fail('a profile should show its facts with their sources: ' + prof.slice(0, 300));
// 21. student worksheet from a lesson, with and without the answer key
await p.goto(`${BASE}/${lessonHref}`); await p.waitForTimeout(1200);
await p.getByRole('tab', { name: 'Teacher' }).click();
const ws = p.getByRole('link', { name: /Student worksheet/ });
await ws.waitFor({ timeout: 15000 });
await ws.click();
await p.locator('.print-sheet').waitFor({ timeout: 15000 });
const student = await p.locator('.print-sheet').innerText();
if (!/Name/.test(student) || /ANSWER KEY/i.test(student)) fail('the student worksheet should have a name line and no answer key');
await p.getByRole('link', { name: 'Show the teacher copy with answers' }).click();
await p.getByRole('status').filter({ hasText: 'Teacher copy: the right answers are marked.' }).waitFor();
const teacher = await p.locator('.print-sheet').innerText();
if (!/ANSWER KEY/i.test(teacher)) fail('the teacher worksheet should include its answer key');
await p.getByRole('link', { name: 'Show the student copy' }).click();
await p.getByRole('status').filter({ hasText: 'Student copy: no answers on the page.' }).waitFor();
if (/ANSWER KEY/i.test(await p.locator('.print-sheet').innerText())) fail('switching back should remove the worksheet answers');
// 22. match the term: a wrong pair is counted, a right pair locks in
await p.goto(`${BASE}/#/play/termmatch`); await p.waitForSelector('[aria-label="Meanings"] button', { timeout: 15000 });
await p.locator('[aria-label="Meanings"] button').first().click();
const termBtns = p.locator('[aria-label="Terms"] button');
if (await termBtns.count() !== 5) fail('five terms should be offered');
// try every term for the chosen meaning until one locks in (the right one disables its button)
let clicks = 0;
for (let i = 0; i < 5; i++) { if (await p.locator('[aria-label="Meanings"] button:disabled').count()) break; await termBtns.nth(i).click(); clicks++; await p.waitForTimeout(150); }
if (await p.locator('[aria-label="Meanings"] button:disabled').count() !== 1) fail('exactly one pair should be matched');
// every click before the one that locked was a wrong pair, and the game must have counted them
const wrongs = clicks - 1;
const status = await p.locator('p[role="status"]').innerText();
if (wrongs > 0 && !new RegExp(`Misses so far: ${wrongs}\\b`).test(status)) fail(`wrong pairs should be counted: ${wrongs} wrong, status says: ${status}`);
if (wrongs === 0 && /Misses so far/.test(status)) fail('no wrong pair was tried, but the status claims misses: ' + status);
// 23. family ties: six questions, an answer shows its Scripture reference
await p.goto(`${BASE}/#/play/familyties`); await p.waitForSelector('[aria-label="Choices"] button', { timeout: 20000 });
await p.locator('[aria-label="Choices"] button').first().click(); await p.waitForTimeout(300);
if (!/See [A-Z0-9]/.test(await p.locator('[aria-label="Question"]').innerText())) fail('an answer should show where Scripture says it');
// 24. note history: a real edit keeps the earlier text, and Restore puts it back in the box
await p.goto(`${BASE}/#/library`); await p.waitForTimeout(900);
await p.locator('.card', { hasText: 'Bread of life' }).locator('button', { hasText: /^Edit$/ }).first().click();
{
  const t = p.locator('textarea[aria-label="Note text"]'); await t.waitFor({ timeout: 10000 });
  await t.fill('This first version of the note is long enough to be worth keeping as history.');
  await p.locator('button', { hasText: /^Save$/ }).click(); await p.waitForTimeout(600);
  await p.locator('.card', { hasText: 'Bread of life' }).locator('button', { hasText: /^Edit$/ }).first().click();
  await t.waitFor({ timeout: 10000 });
  await t.fill('A completely different second version of the note, written much later on.');
  await p.locator('button', { hasText: /^Save$/ }).click(); await p.waitForTimeout(600);
  await p.locator('.card', { hasText: 'Bread of life' }).locator('button', { hasText: /^Edit$/ }).first().click();
  await t.waitFor({ timeout: 10000 });
  await p.locator('summary', { hasText: /Earlier versions/ }).click();
  await p.locator('.note-history button', { hasText: 'Restore' }).first().click();
  if (!/first version of the note/.test(await t.inputValue())) fail('Restore should put the earlier text in the box, got: ' + await t.inputValue());
}
// 25. downloads: the saved-copy check runs and reports
await p.goto(`${BASE}/#/downloads`); await p.waitForTimeout(1200);
await p.locator('button', { hasText: 'Check saved copies' }).click(); await p.waitForTimeout(2500);
if (!/Every saved file is readable|missing or unreadable/.test(await p.locator('[aria-label="Check saved copies"]').innerText())) fail('the saved-copy check should report a result');
// 26. glossary letter index jumps to a term
await p.goto(`${BASE}/#/study/glossary`); await p.waitForSelector('[aria-label="Jump to a letter"] button', { timeout: 15000 });
if (await p.locator('[aria-label="Jump to a letter"] button').count() < 10) fail('the glossary should offer many letters');
await p.locator('[aria-label="Jump to a letter"] button', { hasText: /^T$/ }).click(); await p.waitForTimeout(400);
// and the jump lands somewhere: the first glossary entry at the top of the view is a T term
const landed = await p.evaluate(() => { const el = [...document.querySelectorAll('.page li[id]')].find((e) => { const r = e.getBoundingClientRect(); return r.top >= -2 && r.top < 160; }); return el?.id ?? null; });
if (!landed || !/^T/i.test(landed)) fail('the letter jump should land on a T term, landed on: ' + landed);
// 27. weekly review: a note set to come back to can be marked reviewed
await p.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open('studybible'); r.onsuccess = () => { const tx = r.result.transaction('notes', 'readwrite'); tx.objectStore('notes').add({ uid: 'due-probe', title: 'Due probe note', body: 'Come back to this one.', kind: 'note', targets: [], tags: [], chapterKeys: [], revisitAt: Date.now() - 1000, createdAt: Date.now(), updatedAt: Date.now() }); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }; r.onerror = () => rej(r.error); }));
await p.goto(`${BASE}/#/library`); await p.reload(); await p.waitForTimeout(900);
await p.locator('[role=tab]', { hasText: /^Review$/ }).first().click(); await p.waitForTimeout(500);
await p.locator('li', { hasText: 'Due probe note' }).locator('button', { hasText: 'Reviewed' }).click(); await p.waitForTimeout(500);
if (await p.locator('li', { hasText: 'Due probe note' }).locator('button', { hasText: 'Reviewed' }).count()) fail('a reviewed note should leave the come-back list');
// 28. modern voices: quotations credit their book
await p.goto(`${BASE}/#/study/modern-voices`); await p.waitForSelector('blockquote', { timeout: 15000 });
const mv = await p.locator('.page').innerText();
if (!/Catholic Answers/.test(mv) || !/not Church teaching/.test(mv)) fail('the quotations should be credited and labelled');
// 29. accounts are switched off in this build: the page redirects and nothing offers sign-in or sync
await p.goto(`${BASE}/#/account`); await p.waitForTimeout(1200);
if (/account/i.test(await p.evaluate(() => location.hash))) fail('/account should redirect away when accounts are off');
for (const path of ['/settings', '/more', '/privacy']) {
  await p.goto(`${BASE}/#${path}`); await p.waitForTimeout(1000);
  const t = await p.locator('body').innerText();
  if (/Account (and|&) sync|Sign in to sync|Create account/i.test(t)) fail(`${path} should not mention accounts or sync sign-in: ` + (t.match(/.{40}(Account (and|&) sync|Sign in to sync|Create account).{20}/i) ?? [''])[0]);
}
await b.close(); console.log('review ok');
