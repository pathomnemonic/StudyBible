import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it, beforeAll } from 'vitest';

// serve /data/... from the repository so the real loaders run in node
beforeAll(() => {
  globalThis.fetch = (async (url: string) => {
    const p = `public${String(url).replace(/^https?:\/\/[^/]+/, '').replace(/^\.?\//, '/')}`;
    if (!existsSync(p)) return { ok: false, status: 404, json: async () => null } as Response;
    const txt = readFileSync(p, 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(txt) } as Response;
  }) as typeof fetch;
});

describe('margin counts', () => {
  it('every chapter of every book has sensible margin counts', async () => {
    const { verseResourceCounts } = await import('../src/study/density');
    const ed = JSON.parse(readFileSync('public/data/editions.json', 'utf8')) as { editions: { scheme: string; verseCounts: Record<string, number[]> }[] };
    const vul = ed.editions.find((e) => e.scheme === 'vulgate')!;
    const rows: { book: string; ch: number; max: number; at: number; n: number; chap: number; last: number }[] = [];
    for (const [book, chs] of Object.entries(vul.verseCounts)) {
      for (let c = 1; c <= chs.length; c++) {
        const m = await verseResourceCounts(book, c, chs[c - 1]);
        const vs = [...m.entries()].filter(([k]) => k > 0);
        const [at, max] = vs.sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
        rows.push({ book, ch: c, max, at, n: chs[c - 1], chap: m.get(0) ?? 0, last: m.get(chs[c - 1]) ?? 0 });
      }
    }
    // a verse can be richly annotated, but a count is never absurd, and whole-chapter notes are kept off the verses
    expect(Math.max(...rows.map((r) => r.max))).toBeLessThan(150);
    expect(Math.max(...rows.map((r) => r.chap))).toBeLessThan(60);
    expect(rows.every((r) => Number.isFinite(r.max) && r.max >= 0)).toBe(true);
    expect(rows.length).toBeGreaterThan(1000);
  }, 600000);

  it('the shipped index (data/density) equals a fresh count of every chapter, with and without Haydock (run: npx vite-node scripts/launch/make-density.ts)', async () => {
    const { computeVerseResourceCounts } = await import('../src/study/density');
    const ed = JSON.parse(readFileSync('public/data/editions.json', 'utf8')) as { editions: { id: string; verseCounts: Record<string, number[]> }[] };
    const vul = ed.editions.find((e) => e.id === 'vulgate')!;
    let nonEmpty = 0;
    for (const [book, chs] of Object.entries(vul.verseCounts)) {
      const idx = JSON.parse(readFileSync(`public/data/density/${book}.json`, 'utf8'));
      for (let c = 1; c <= chs.length; c++) {
        const row = idx.c[String(c)];
        expect(row?.n, `${book} ${c}`).toBe(chs[c - 1]);
        const base = new Map<number, number>(row.b);
        const all = new Map<number, number>(row.b);
        for (const [v, n] of row.h) all.set(v, (all.get(v) ?? 0) + n);
        const sorted = (m: Map<number, number>) => [...m.entries()].filter(([, n]) => n > 0).sort((a, b) => a[0] - b[0]);
        expect(sorted(base), `${book} ${c} without Haydock`).toEqual(sorted(await computeVerseResourceCounts(book, c, chs[c - 1], false)));
        expect(sorted(all), `${book} ${c} with Haydock`).toEqual(sorted(await computeVerseResourceCounts(book, c, chs[c - 1], true)));
        if (row.b.length) nonEmpty++;
      }
    }
    expect(nonEmpty).toBeGreaterThan(900); // the index really holds counts, not an empty file per chapter
  }, 600000);
  it('the reader reads the index, not the commentaries', async () => {
    const asked: string[] = [];
    const real = globalThis.fetch;
    globalThis.fetch = (async (url: string) => { asked.push(String(url)); return real(url); }) as typeof fetch;
    try {
      const { verseResourceCounts } = await import('../src/study/density');
      await verseResourceCounts('LUK', 2, 52, true);
    } finally { globalThis.fetch = real; }
    expect(asked.filter((u) => /density\/LUK\.json/.test(u)).length).toBeLessThanOrEqual(1);
    expect(asked.filter((u) => /commentary|library|resources|ccc-links/.test(u))).toEqual([]);
  });
});
