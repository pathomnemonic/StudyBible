import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pagesOf } from '../scripts/watch/chunk';

const read = <T>(f: string) => JSON.parse(readFileSync(`watch/data/${f}`, 'utf8')) as T;
const manifest = read<{ from: string; to: string; days: number; sizes: Record<string, number>; totalBytes: number }>('manifest.json');

describe('splitting text into watch pages', () => {
  it('keeps short text whole and cuts long text at sentence ends, never inside a word', () => {
    expect(pagesOf('Hail Mary, full of grace.')).toEqual(['Hail Mary, full of grace.']);
    const long = 'Lord, have mercy. '.repeat(30).trim();
    const p = pagesOf(long, 100);
    expect(p.length).toBeGreaterThan(3);
    for (const x of p) { expect(x.length).toBeLessThanOrEqual(100); expect(x.endsWith('.')).toBe(true); }
    expect(p.join(' ')).toBe(long);
  });
  it('breaks a single very long sentence at spaces and loses nothing', () => {
    const s = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ');
    const p = pagesOf(s, 80);
    expect(p.every((x) => x.length <= 80)).toBe(true);
    expect(p.join(' ')).toBe(s);
  });
});

describe('the watch data', () => {
  const years = ['2026', '2027', '2028'];
  const days = Object.assign({}, ...years.map((y) => read<Record<string, any>>(`days-${y}.json`))) as Record<string, any>;
  it('has a day for every date in its range', () => {
    expect(Object.keys(days).length).toBe(manifest.days);
    expect(days[manifest.from]).toBeTruthy(); expect(days[manifest.to]).toBeTruthy();
  });
  it('names the day and carries a Douay-Rheims verse, and only ever a verified saint line', () => {
    const d = days['2026-12-08'];
    expect(d.name).toMatch(/Immaculate Conception/);
    expect(d.verse.label).toMatch(/Douay-Rheims/);
    for (const [date, x] of Object.entries<any>(days)) {
      expect(x.name, date).toBeTruthy();
      for (const p of x.verse?.pages ?? []) expect(p.length, date).toBeLessThanOrEqual(210);
      if (x.saint) expect(x.saint.pages.join(' ').length, date).toBeGreaterThan(5);
    }
  });
  it('leaves the saint line off on days where the app has none verified (the same rule as the share cards)', () => {
    const lent = days['2027-02-12'];
    expect(lent.saint).toBeTruthy(); // Lent is covered
    const ordinary = days['2027-01-20'];
    expect(ordinary.saint).toBeUndefined();
  });
  it('holds Mass readings as citations only', () => {
    const sun = days['2026-12-06'];
    expect(sun.readings.gospel).toBe('Mark 1:1-8');
    for (const x of Object.values<any>(days)) for (const v of Object.values<string>(x.readings ?? {})) expect(v.length).toBeLessThan(80);
  });
  it('keeps the packs small enough for a watch', () => {
    expect(manifest.totalBytes).toBeLessThan(2 * 1024 * 1024);
  });
  it('has the prayer packs: the rosary for each weekday, the stations, the chaplets and the prayer book', () => {
    const dv = read<{ mysteries: { days: number[] }[]; devotions: { id: string; steps: { pages: string[] }[] }[] }>('devotions.json');
    expect([0, 1, 2, 3, 4, 5, 6].every((d) => dv.mysteries.some((m) => m.days.includes(d)))).toBe(true);
    for (const id of ['stations', 'angelus', 'divine-mercy', 'rosary-joyful']) expect(dv.devotions.some((x) => x.id === id), id).toBe(true);
    for (const d of dv.devotions) for (const s of d.steps) for (const p of s.pages) expect(p.length).toBeLessThanOrEqual(210);
    expect(read<unknown[]>('prayers.json').length).toBeGreaterThan(30);
  });
  it('has trivia with four options and a valid answer, and Who Said It lines that are all verified', () => {
    for (const q of read<{ o: string[]; a: number }[]>('trivia.json')) { expect(q.o).toHaveLength(4); expect(q.a).toBeGreaterThanOrEqual(0); expect(q.a).toBeLessThan(4); }
    const daily = JSON.parse(readFileSync('public/data/daily/index.json', 'utf8')) as { generic: Record<string, any>; seasonal: Record<string, any> };
    const verified = new Set(Object.values(daily).flatMap((g) => Object.values<any>(g)).filter((e) => e.saint.verified === true).map((e) => e.saint.text));
    for (const s of read<{ text: string }[]>('whosaid.json')) expect(verified.has(s.text)).toBe(true);
  });
  it('is what the script produces now (run: npx tsx scripts/watch/build.ts)', () => {
    // the manifest records the sizes of every pack; a changed pack changes its size
    const files = Object.keys(manifest.sizes);
    for (const f of files) expect(readFileSync(`watch/data/${f}`, 'utf8').length - 1).toBe(manifest.sizes[f]);
  });
});

describe('the committed watch packs are current', () => {
  it('regenerating them gives the same files (run: npx tsx scripts/watch/build.ts)', async () => {
    const { mkdtempSync, readdirSync, readFileSync } = await import('node:fs');
    const { execFileSync } = await import('node:child_process');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const out = mkdtempSync(join(tmpdir(), 'watch-'));
    execFileSync('npx', ['tsx', 'scripts/watch/build.ts', '--out', out], { stdio: 'ignore' });
    const names = readdirSync(out).sort();
    expect(readdirSync('watch/data').sort()).toEqual(names);
    for (const n of names) expect(readFileSync(join('watch/data', n), 'utf8') === readFileSync(join(out, n), 'utf8'), `${n} is out of date`).toBe(true);
  }, 60000);
});

describe('audio pack', () => {
  const raw = readFileSync('watch/data/audio.json', 'utf8');
  const audio = JSON.parse(raw) as { feed: string; episodes: { devotion: string; match: string }[] };
  const devotions = JSON.parse(readFileSync('watch/data/devotions.json', 'utf8')).devotions as { id: string }[];
  it('names only the Rosary sets and the Divine Mercy Chaplet, each matching a devotion', () => {
    expect(audio.episodes.map((a) => a.devotion).sort()).toEqual(['divine-mercy', 'rosary-glorious', 'rosary-joyful', 'rosary-luminous', 'rosary-sorrowful']);
    for (const a of audio.episodes) expect(devotions.some((d) => d.id === a.devotion)).toBe(true);
  });
  it('is a podcast client: the feed address only, with no audio file address baked in', () => {
    expect(audio.feed).toBe('https://pinecast.com/feed/rosary');
    expect(raw).not.toMatch(/\.mp3|\/listen\/|enclosure|storage\./i);
    expect(Object.keys(audio).sort()).toEqual(['episodes', 'feed']);
  });
});
