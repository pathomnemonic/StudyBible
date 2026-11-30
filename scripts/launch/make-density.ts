/**
 * Builds public/data/density/<BOOK>.json: the reader's margin counts for every chapter, so the reader does not have to read the
 * commentaries to draw them (see `verseResourceCounts` in src/study/density.ts). Uses the app's own counting code, run over the files
 * in public/data, so the index and a live count cannot disagree; tests/density.test.ts checks every chapter against a fresh count.
 *   Run: npx vite-node scripts/launch/make-density.ts     (after any change to the commentaries, the library index, the resource
 *   links or the Catechism links; vite-node, not tsx, because the counting code reads its data through the app's loader)
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PUB = join(process.cwd(), 'public');
// the loader fetches /data/...; answer from the repository instead of the network
globalThis.fetch = (async (url: string) => {
  const p = join(PUB, String(url).replace(/^https?:\/\/[^/]+/, '').replace(/^\.?\/(StudyBible\/)?/, '/'));
  if (!existsSync(p)) return new Response(null, { status: 404 });
  return new Response(readFileSync(p), { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

const { computeVerseResourceCounts } = await import('../../src/study/density');
const vul = (JSON.parse(readFileSync(join(PUB, 'data/editions.json'), 'utf8')).editions as { id: string; verseCounts: Record<string, number[]> }[]).find((e) => e.id === 'vulgate')!;
const OUT = join(PUB, 'data/density');
export async function buildDensity(): Promise<Map<string, unknown>> {
  const files = new Map<string, unknown>();
  for (const [book, counts] of Object.entries(vul.verseCounts)) {
    const c: Record<string, { n: number; b: [number, number][]; h: [number, number][] }> = {};
    for (let ch = 1; ch <= counts.length; ch++) {
      const n = counts[ch - 1];
      const all = await computeVerseResourceCounts(book, ch, n, true);
      const base = await computeVerseResourceCounts(book, ch, n, false);
      const b = [...base.entries()].filter(([, k]) => k > 0).sort((x, y) => x[0] - y[0]) as [number, number][];
      const h = [...all.entries()].map(([v, k]) => [v, k - (base.get(v) ?? 0)] as [number, number]).filter(([, k]) => k > 0).sort((x, y) => x[0] - y[0]);
      if (b.length || h.length) c[String(ch)] = { n, b, h };
      else c[String(ch)] = { n, b: [], h: [] };
    }
    files.set(book, { v: 1, book, c });
  }
  return files;
}
if (process.argv.includes('--write') || !process.env.VITEST) {
  const files = await buildDensity();
  if (existsSync(OUT)) for (const f of readdirSync(OUT)) rmSync(join(OUT, f));
  mkdirSync(OUT, { recursive: true });
  let bytes = 0;
  for (const [book, data] of files) { const t = JSON.stringify(data); bytes += t.length; writeFileSync(join(OUT, `${book}.json`), t); }
  console.log(`density: ${files.size} books, ${Math.round(bytes / 1024)} KB`);
}
