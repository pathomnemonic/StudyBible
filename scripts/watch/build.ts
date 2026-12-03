// Writes the data both watch apps (Apple Watch and Wear OS) carry, as plain JSON, from the app's own data. Nothing is generated or invented:
// every verse is the public-domain Douay-Rheims, a saint line goes in only if the app marks it verified, Mass readings are citations only, and the prayers
// are the app's existing traditional prayer book.
//   npx tsx scripts/watch/build.ts [--from 2026-12-01] [--to 2028-01-31] [--out watch/data]
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { addDays, iso, parseIso } from '../../src/liturgy/compute';
import { dutiesOn } from '../../src/liturgy/discipline';
import { BOOK_PRAYERS } from '../../src/data/prayerbook';
import { ANGELUS, MERCY, MYSTERIES, REGINA, STATIONS, SORROWS, rosary, type Devotion } from '../../src/data/devotions';
import { MORE } from '../../src/data/devotions2';
import { PLANS, MORE_PLANS } from '../../src/data/novenas';
import { LENSES } from '../../src/data/examination';
import { ADVENT_REFS } from '../../src/plans/adventRefs';
import { getBook } from '../../src/lib/canon';
import { parseRefId } from '../../src/lib/refs';
import { buildDay, verseCard } from '../social/lib';
import { pagesOf } from './chunk';
import { CREEDAL } from '../../src/pray/creedal';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const FROM = arg('from', '2026-12-01'), TO = arg('to', '2028-01-31'), OUT = arg('out', 'watch/data');
const PUBLIC = new URL('../../public/data/', import.meta.url).pathname;
const readJson = <T>(p: string): T => JSON.parse(readFileSync(p, 'utf8')) as T;
mkdirSync(OUT, { recursive: true });
const write = (name: string, v: unknown) => { const s = JSON.stringify(v); writeFileSync(`${OUT}/${name}`, s + '\n'); return s.length; };
const sizes: Record<string, number> = {};
const page = (t: string) => pagesOf(t, 210);

// ---- saint of the day: the name and the opening of the entry in Butler's Lives of the Saints (old, public domain; the text is an unproofread scan, so only the opening is shown) ----
interface ButlerEntry { name: string; heading: string; text: string[] }
const butlerCache = new Map<string, Record<string, ButlerEntry[]>>();
function saintOfDay(date: string): { name: string; blurb: string } | null {
  const mm = date.slice(5, 7), dd = String(+date.slice(8, 10));
  const f = `${PUBLIC}saints/butler/${mm}.json`;
  if (!existsSync(f)) return null;
  if (!butlerCache.has(mm)) butlerCache.set(mm, readJson<{ days: Record<string, ButlerEntry[]> }>(f).days);
  const e = butlerCache.get(mm)![dd]?.[0];
  if (!e) return null;
  const name = e.name.replace(/\.$/, '').replace(/\s+/g, ' ').trim();
  const first = (e.text[0] ?? '').replace(/\s+/g, ' ').trim();
  const cut = first.length > 240 ? first.slice(0, 240).replace(/\s+\S*$/, '') + '…' : first;
  return name ? { name, blurb: cut } : null;
}

// ---- days ----
interface Day {
  name: string; season: string; color: string; rank: string;
  verse?: { label: string; pages: string[] };
  saint?: { who: string; pages: string[] };
  question?: string;
  readings?: { first?: string; psalm?: string; second?: string; gospel?: string };
  duties: { kind: string; title: string }[];
  saintOfDay?: { name: string; blurb: string };
}
const byYear: Record<string, Record<string, Day>> = {};
let nDays = 0, noSaint = 0;
for (let d = parseIso(FROM); iso(d) <= TO; d = addDays(d, 1)) {
  const date = iso(d);
  const x = buildDay(date);
  const day: Day = { name: x.liturgical.name, season: x.liturgical.season, color: x.liturgical.color, rank: x.liturgical.rank, duties: dutiesOn(d, 'usa').map((u) => ({ kind: u.kind, title: u.title })) };
  const dw = x.dailyWord;
  if (dw?.verse) day.verse = { label: `${dw.verse.label} (Douay-Rheims)`, pages: page(dw.verse.text) };
  const f = dw?.church.father;
  if (f && f.verified) day.saint = { who: f.who + (f.work && !f.who.includes(f.work) ? `, ${f.work}` : ''), pages: page(f.text) }; else noSaint++;
  if (dw?.reflectionQuestion) day.question = dw.reflectionQuestion;
  const c = x.massReadings?.citations;
  if (c) day.readings = { first: c.first_reading, psalm: c.responsorial_psalm, second: c.second_reading, gospel: c.gospel };
  const s = saintOfDay(date);
  if (s) day.saintOfDay = s;
  (byYear[date.slice(0, 4)] ??= {})[date] = day;
  nDays++;
}
for (const [y, days] of Object.entries(byYear)) sizes[`days-${y}.json`] = write(`days-${y}.json`, days);

// ---- prayers (the app's traditional prayer book, paged) ----
sizes['prayers.json'] = write('prayers.json', BOOK_PRAYERS.map((p) => ({ id: p.id, title: p.title, tags: p.tags, pages: page(p.text) })));

// ---- devotions: rosary sets, chaplets, stations, holy hour ... (steps keep their counts and pauses; Scripture is a citation only) ----
const devo = (d: Devotion) => ({ id: d.id, name: d.name, blurb: d.blurb, steps: d.steps.map((s) => ({ title: s.title, pages: s.text ? page(s.text) : [], refs: s.refs ?? null, count: s.count ?? null, seconds: s.seconds ?? null, note: s.note ?? null })) });
sizes['devotions.json'] = write('devotions.json', {
  mysteries: MYSTERIES.map((m) => ({ id: m.id, name: m.name, days: m.days, mysteries: m.mysteries })),
  devotions: [...MYSTERIES.map(rosary), ANGELUS, REGINA, MERCY, STATIONS, SORROWS, ...MORE].map(devo),
});

// ---- novenas and the examination of conscience ----
sizes['novenas.json'] = write('novenas.json', [...PLANS, ...MORE_PLANS].map((p) => ({ id: p.id, name: p.name, blurb: p.blurb, opening: p.opening ? page(p.opening) : [], days: p.days.map((d) => ({ title: d.title, refs: d.refs ?? null, prayer: page(d.prayer ?? '') })) })));
sizes['examination.json'] = write('examination.json', LENSES.map((l) => ({ id: l.id, title: l.title, blurb: l.blurb, sections: l.sections.map((s) => ({ id: s.id, title: s.title, qs: s.qs })) })));

// ---- trivia: the app's checked multiple-choice questions that fit a small screen ----
const triviaDir = new URL('../../src/data/trivia/', import.meta.url).pathname;
const tq: { id: string; d: number; q: string; o: string[]; a: number; why: string }[] = [];
for (const f of ['doctrine', 'history', 'liturgy', 'prayer', 'saints', 'scripture', 'doctrine.b', 'history.b', 'liturgy.b', 'prayer.b', 'saints.b', 'scripture.b']) {
  for (const q of readJson<{ id: string; d: number; q: string; o: string[]; a: number; why: string }[]>(`${triviaDir}${f}.json`)) {
    if (q.q.length <= 150 && q.o.length === 4 && q.o.every((o) => o.length <= 38) && q.why.length <= 240) tq.push({ id: q.id, d: q.d, q: q.q, o: q.o, a: q.a, why: q.why });
  }
}
sizes['trivia.json'] = write('trivia.json', tq);

// ---- Who Said It (verified lines only) and Which Book (the days' verses) ----
const daily = readJson<{ generic: Record<string, any>; seasonal: Record<string, any> }>(`${PUBLIC}daily/index.json`);
const said: { id: string; text: string; who: string }[] = [];
for (const [kind, g] of Object.entries(daily)) for (const [k, e] of Object.entries<any>(g)) if (e.saint?.verified === true && e.saint.text.length <= 200) said.push({ id: `${kind[0]}-${k}`, text: e.saint.text, who: String(e.saint.who).replace(/\s*\(.*$/, '').replace(/^St\.\s*/, 'St. ') });
// the same line is kept for more than one date in the daily data: one copy is enough here
const saidUnique = said.filter((s, i) => said.findIndex((t) => t.text === s.text) === i);
sizes['whosaid.json'] = write('whosaid.json', saidUnique);

const MEMORIZE = ['JHN.3.16', 'JHN.14.6', 'JHN.1.14', 'JHN.8.12', 'JHN.15.12', 'JHN.11.25', 'MAT.11.28', 'MAT.6.33', 'MAT.7.7', 'MAT.28.20', 'LUK.1.38', 'LUK.6.36', 'LUK.11.9', 'ROM.8.28', 'ROM.12.2', '1CO.13.13', 'GAL.2.20', 'EPH.2.8', 'PHP.4.13', 'COL.3.23', '1TH.5.16', '2TI.3.16', 'HEB.11.1', 'HEB.12.1', 'JAS.1.5', '1PE.5.7', '1JN.4.8', 'REV.3.20', 'PSA.22.1', 'PSA.26.1', 'PSA.118.105', 'PSA.50.12', 'PRO.3.5', 'ISA.40.31', 'ISA.41.10', 'JER.29.11', 'MRK.10.14', 'LUK.2.14', 'JHN.20.29', 'ACT.1.8'];
const verses: { id: string; book: string; label: string; pages: string[] }[] = [];
const missing: string[] = [];
for (const id of MEMORIZE) {
  const r = parseRefId(id); const v = r ? verseCard(r) : null;
  if (!v || v.text.length > 230) { missing.push(id); continue; }
  verses.push({ id, book: getBook(r!.book).name, label: v.label, pages: page(v.text) });
}
sizes['memorize.json'] = write('memorize.json', verses);
sizes['books.json'] = write('books.json', Object.values((await import('../../src/lib/canon')).BOOKS).map((b) => b.name));

// ---- plans: Bible in a Year (citations) and the Advent walk ----
const biay = readJson<{ days: Record<string, { passages: string[]; title?: string }> }>(`${PUBLIC}media/biay.json`).days;
const cite = (id: string) => { const r = parseRefId(id.includes('.') ? id : id); return r ? `${getBook(r.book).name} ${r.c1}${r.c2 !== r.c1 ? '-' + r.c2 : ''}${r.v1 ? ':' + r.v1 + (r.v2 && r.v2 !== r.v1 ? '-' + r.v2 : '') : ''}` : id; };
const biayDays = Array.from({ length: 365 }, (_, i) => { const d = biay[String(i + 1)]; return { day: i + 1, title: d?.title ?? `Day ${i + 1}`, passages: (d?.passages ?? []).map(cite) }; });
sizes['plans.json'] = write('plans.json', { biay: biayDays, advent: { name: 'Advent: Isaiah and the infancy narratives', days: ADVENT_REFS.map((r) => ({ passages: [cite(r)] })) } });

// ---- audio: the Creedal "The Holy Rosary" podcast, read like a podcast client does ----
// The pack holds only the show's public RSS feed address and which episode title goes with which devotion (a lookup key, not display text).
// No audio, no enclosure address, no title or duration is stored: the watch reads the feed when the person opens Listen, shows the show's and the
// episodes' names as the feed presents them, and on Download fetches the file from the feed's own enclosure address, as any podcast app does.
const FEED = 'https://pinecast.com/feed/rosary';
const audio = { feed: FEED, episodes: Object.entries(CREEDAL).map(([key, e]) => ({ devotion: key === 'mercy' ? 'divine-mercy' : `rosary-${key}`, match: e.short })) };
sizes['audio.json'] = write('audio.json', audio);

// ---- manifest ----
const manifest = { version: 1, from: FROM, to: TO, days: nDays, trivia: tq.length, whosaid: saidUnique.length, memorize: verses.length, daysWithoutVerifiedSaint: noSaint, sizes, totalBytes: Object.values(sizes).reduce((a, b) => a + b, 0) };
writeFileSync(`${OUT}/manifest.json`, JSON.stringify(manifest, null, 1) + '\n');
console.log(`${nDays} days, ${tq.length} trivia, ${saidUnique.length} verified saint lines, ${verses.length} memorize verses${missing.length ? ` (missing: ${missing.join(' ')})` : ''}; ${(manifest.totalBytes / 1024).toFixed(0)} KB`);
console.log(Object.entries(sizes).map(([k, v]) => `${k} ${(v / 1024).toFixed(0)}KB`).join(', '));
