import { getJson } from '../data/loader';
import { onDevice } from '../lib/onDevice';

/** character ranges, by "block.run", inside one chapter that are the words of Jesus */
export type RedRanges = Record<string, [number, number][]>;
const cache = new Map<string, Promise<Record<string, RedRanges> | null>>();

/** The words of Jesus for a chapter of an edition that has them marked (see scripts/ingest/jesus.ts); null when it has none. */
export async function jesusWords(edition: string, book: string, chapter: number): Promise<RedRanges | null> {
  const k = `${edition}/${book}`;
  // most books (and some editions) have no file at all; in the store app a missing file was asked of the website on every open
  if (!cache.has(k)) cache.set(k, onDevice(`jesus/${edition}/${book}.json`).then((here) => (here ? getJson<Record<string, RedRanges>>(`jesus/${edition}/${book}.json`, true) : null)).catch(() => null));
  return (await cache.get(k))?.[String(chapter)] ?? null;
}
