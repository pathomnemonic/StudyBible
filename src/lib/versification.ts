/**
 * Versification: translating between an edition's native chapter/verse numbers and the
 * app's stable *anchor* numbering (the Clementine Vulgate, as used by the Douay-Rheims).
 *
 * Why an anchor? Notes, highlights, cross-references, commentary and episode mappings must
 * survive a change of translation. Each of them is stored against an anchor verse id such as
 * `PSA.22.1`. An edition declares which numbering `scheme` it uses; the rules below describe how
 * that scheme departs from the anchor. Everything not covered by a rule is the identity mapping,
 * and chapters known to differ without a verified rule are reported as `exact: false` so the UI
 * can say so instead of silently pointing at the wrong verse.
 */
import type { Ref } from './refs';
import type { Scheme } from './types';

/** [book, nativeChapter, nativeV1, nativeV2, anchorChapter, anchorV1, anchorV2] */
export type Rule = [string, number, number, number, number, number, number];

export interface VersificationData {
  version: number;
  schemes: Record<
    string,
    {
      description: string;
      rules: Rule[];
      /** book → list of native chapters whose numbering is known to differ with no verified rule. */
      unverifiedChapters: Record<string, number[]>;
      /** book → reason the whole book cannot be aligned verse-by-verse. */
      unalignedBooks: Record<string, string>;
    }
  >;
}

export interface MapResult {
  c: number;
  v1: number;
  v2: number;
  /** true when the mapping comes from a verified rule or a verified identity. */
  exact: boolean;
  /** Human-readable caveat when exact is false. */
  note?: string;
  /**
   * The verse is the first (`startsGroup`) or last (`endsGroup`) verse of a verified rule whose two sides differ in length:
   * Matthew 17:14-15 in modern Bibles is the Vulgate's 17:14, and John 6:51 is the Vulgate's 6:51-52 (a one-verse side is both
   * first and last). A passage that starts at the first, or ends at the last, takes whole verses and nothing beyond, so that end
   * is exact; one that starts or ends inside the group (Matthew 17:15 alone) is not, and `exact` itself stays false.
   */
  startsGroup?: boolean;
  endsGroup?: boolean;
}

interface Index {
  native: Map<string, Rule[]>; // key "BOOK.c"
  anchor: Map<string, Rule[]>; // key "BOOK.c"
  unverified: Map<string, Set<number>>;
  unaligned: Record<string, string>;
}

const indexes = new Map<string, Index>();

export function loadVersification(data: VersificationData) {
  indexes.clear();
  for (const [scheme, s] of Object.entries(data.schemes)) {
    const idx: Index = { native: new Map(), anchor: new Map(), unverified: new Map(), unaligned: s.unalignedBooks };
    for (const r of s.rules) {
      const nk = `${r[0]}.${r[1]}`;
      const ak = `${r[0]}.${r[4]}`;
      (idx.native.get(nk) ?? idx.native.set(nk, []).get(nk)!).push(r);
      (idx.anchor.get(ak) ?? idx.anchor.set(ak, []).get(ak)!).push(r);
    }
    for (const [b, chs] of Object.entries(s.unverifiedChapters)) idx.unverified.set(b, new Set(chs));
    indexes.set(scheme, idx);
  }
}

export function isLoaded() {
  return indexes.size > 0;
}

const identity = (c: number, v: number, exact = true, note?: string): MapResult => ({ c, v1: v, v2: v, exact, note });

function caveat(idx: Index | undefined, book: string, nativeChapter: number): string | undefined {
  if (!idx) return undefined;
  if (idx.unaligned[book]) return idx.unaligned[book];
  if (idx.unverified.get(book)?.has(nativeChapter))
    return 'Verse numbering in this chapter differs between editions; the matching verse may be off by one or two.';
  return undefined;
}

/** Native (edition) verse → anchor verse(s). */
export function toAnchor(scheme: Scheme, book: string, c: number, v: number): MapResult {
  if (scheme === 'vulgate') return identity(c, v);
  const idx = indexes.get(scheme);
  if (!idx) return identity(c, v, false, `No verified versification data is loaded for ${scheme}.`);
  const rules = idx.native.get(`${book}.${c}`);
  if (rules) {
    for (const r of rules) {
      if (v >= r[2] && v <= r[3]) {
        const len = r[6] - r[5];
        const nlen = r[3] - r[2];
        const note = caveat(idx, book, c);
        if (len === nlen) return { c: r[4], v1: r[5] + (v - r[2]), v2: r[5] + (v - r[2]), exact: !note, note };
        const ok = !note && r[2] !== 0;
        return { c: r[4], v1: r[5], v2: r[6], exact: false, note: note ?? 'This verse corresponds to a group of verses in the other numbering.', startsGroup: ok && v === r[2], endsGroup: ok && v === r[3] };
      }
    }
    return identity(c, v, false, 'Outside the verified mapping for this chapter.');
  }
  const note = caveat(idx, book, c);
  return identity(c, v, !note, note);
}

/** Anchor verse → native (edition) verse(s). */
export function fromAnchor(scheme: Scheme, book: string, c: number, v: number): MapResult {
  if (scheme === 'vulgate') return identity(c, v);
  const idx = indexes.get(scheme);
  if (!idx) return identity(c, v, false, `No verified versification data is loaded for ${scheme}.`);
  const rules = idx.anchor.get(`${book}.${c}`);
  if (rules) {
    for (const r of rules) {
      if (v >= r[5] && v <= r[6]) {
        const len = r[6] - r[5];
        const nlen = r[3] - r[2];
        const note = caveat(idx, book, r[1]);
        if (len === nlen) return { c: r[1], v1: r[2] + (v - r[5]), v2: r[2] + (v - r[5]), exact: !note, note };
        const ok = !note && r[2] !== 0;
        return { c: r[1], v1: r[2], v2: r[3], exact: false, note: note ?? 'This verse corresponds to a group of verses in the other numbering.', startsGroup: ok && v === r[5], endsGroup: ok && v === r[6] };
      }
    }
    // Never clamp an unmapped verse to a nearby one. Preserve its address and disclose that it cannot be placed.
    return identity(c, v, false, 'Beyond the verified verse mapping for this chapter.');
  }
  const note = caveat(idx, book, c);
  return identity(c, v, !note, note);
}

/** Which native chapter(s) does an anchor chapter live in (usually one)? */
export function nativeChaptersFor(scheme: Scheme, book: string, anchorChapter: number): number[] {
  if (scheme === 'vulgate') return [anchorChapter];
  const rules = indexes.get(scheme)?.anchor.get(`${book}.${anchorChapter}`);
  if (!rules) return [anchorChapter];
  return [...new Set(rules.map((r) => r[1]))].sort((a, b) => a - b);
}

/** Which anchor chapter(s) does a native chapter map to? */
export function anchorChaptersFor(scheme: Scheme, book: string, nativeChapter: number): number[] {
  if (scheme === 'vulgate') return [nativeChapter];
  const rules = indexes.get(scheme)?.native.get(`${book}.${nativeChapter}`);
  if (!rules) return [nativeChapter];
  return [...new Set(rules.map((r) => r[4]))].sort((a, b) => a - b);
}

export function bookAlignmentNote(scheme: Scheme, book: string): string | undefined {
  return indexes.get(scheme)?.unaligned[book];
}

export function chapterAlignmentNote(scheme: Scheme, book: string, nativeChapter: number): string | undefined {
  return caveat(indexes.get(scheme), book, nativeChapter);
}

/** Whether one whole source chapter maps to one whole target chapter without an unverified boundary. */
function wholeChapterMapsExactly(from: Scheme, to: Scheme, book: string, chapter: number): boolean {
  if (from === 'vulgate') {
    const native = nativeChaptersFor(to, book, chapter);
    const nativeChapter = native[0];
    // One target chapter is not enough: it may merge this anchor chapter with another
    // (e.g. Vulgate Psalms 114 and 115 both occupy English Psalm 116).
    const reverse = nativeChapter === undefined ? [] : anchorChaptersFor(to, book, nativeChapter);
    return native.length === 1 && nativeChapter !== undefined &&
      reverse.length === 1 && reverse[0] === chapter &&
      !chapterAlignmentNote(to, book, nativeChapter) && !bookAlignmentNote(to, book);
  }
  if (bookAlignmentNote(from, book)) return false;
  const refs = chapterToAnchorRefs(from, book, chapter);
  const first = refs[0];
  return refs.length === 1 && !!first && first.exact && first.ref.v1 === undefined;
}

/** Convert a whole passage between numbering schemes. The result may be wider than the input. */
export function convertRef(from: Scheme, to: Scheme, r: Ref): { ref: Ref; exact: boolean } {
  if (from === to) return { ref: r, exact: true };
  const start = from === 'vulgate' ? fromAnchor(to, r.book, r.c1, r.v1 ?? 1) : toAnchor(from, r.book, r.c1, r.v1 ?? 1);
  const end =
    r.v2 === undefined
      ? undefined
      : from === 'vulgate'
        ? fromAnchor(to, r.book, r.c2, r.v2)
        : toAnchor(from, r.book, r.c2, r.v2);
  const endChapters = r.c2 === r.c1 || end
    ? [end?.c ?? start.c]
    : from === 'vulgate'
      ? nativeChaptersFor(to, r.book, r.c2)
      : anchorChaptersFor(from, r.book, r.c2);
  const endChapter = endChapters[endChapters.length - 1] ?? r.c2;
  let chapterRangeExact = true;
  if (r.c2 !== r.c1 || r.v1 === undefined) {
    const firstWholeChapter = r.v1 === undefined ? r.c1 : r.c1 + 1;
    const lastWholeChapter = r.v2 === undefined ? r.c2 : r.c2 - 1;
    for (let c = firstWholeChapter; c <= lastWholeChapter; c++) {
      if (!wholeChapterMapsExactly(from, to, r.book, c)) { chapterRangeExact = false; break; }
    }
    if (r.v2 === undefined && r.c2 !== r.c1 && endChapters.length !== 1) chapterRangeExact = false;
  }
  return {
    ref: {
      book: r.book,
      c1: start.c,
      v1: r.v1 === undefined ? undefined : start.v1,
      c2: end ? end.c : endChapter,
      v2: end ? end.v2 : r.v1 === undefined ? undefined : start.v2,
    },
    // A passage is carried exactly when each end lands on a whole verse of the other numbering: one verse for one, or the first
    // (for the start) or last (for the end) verse of a verified group whose two sides differ in length.
    // A bare verse inside a two-into-one join (Matthew 17:15) has no end of its own over there, so it stays inexact.
    exact: (start.exact || (r.v1 !== undefined && !!start.startsGroup)) && (end ? end.exact || !!end.endsGroup : true) && chapterRangeExact,
  };
}

/** The English-tradition number for a Vulgate psalm chapter, e.g. 22 → "23". Used for dual labelling. */
export function psalmEnglishNumber(vulgateChapter: number, verse?: number): number {
  const c = vulgateChapter;
  if (c <= 8) return c;
  if (c === 9) return verse !== undefined && verse >= 22 ? 10 : 9;
  if (c >= 10 && c <= 112) return c + 1;
  if (c === 113) return verse !== undefined && verse >= 9 ? 115 : 114;
  if (c === 114 || c === 115) return 116;
  if (c >= 116 && c <= 145) return c + 1;
  if (c === 146 || c === 147) return 147;
  return c;
}

/** Vulgate → English label for psalms ("Ps 22" → "Ps 22 (23)"), or '' for books where it does not apply. */
export function psalmDualLabel(vulgateChapter: number): string {
  const e = psalmEnglishNumber(vulgateChapter);
  const spans: Record<number, string> = { 9: '9–10', 113: '114–115', 114: '116:1–9', 115: '116:10–19', 146: '147:1–11', 147: '147:12–20' };
  const label = spans[vulgateChapter] ?? String(e);
  return label === String(vulgateChapter) ? '' : label;
}

/**
 * Anchor refs covering a *whole native chapter* (e.g. English Ps 10 → Vulgate Ps 9:22–39,
 * English Ps 116 → Vulgate Ps 114 + 115). Used for plans/episodes that list chapters in modern numbering.
 */
export function chapterToAnchorRefs(scheme: Scheme, book: string, nativeChapter: number): { ref: Ref; exact: boolean }[] {
  if (scheme === 'vulgate') return [{ ref: { book, c1: nativeChapter, c2: nativeChapter }, exact: true }];
  const idx = indexes.get(scheme);
  const rules = idx?.native.get(`${book}.${nativeChapter}`);
  const note = caveat(idx, book, nativeChapter);
  if (!rules) return [{ ref: { book, c1: nativeChapter, c2: nativeChapter }, exact: !note && !bookAlignmentNote(scheme, book) }];
  const by = new Map<number, [number, number]>();
  for (const r of rules) {
    const cur = by.get(r[4]);
    by.set(r[4], cur ? [Math.min(cur[0], r[5]), Math.max(cur[1], r[6])] : [r[5], r[6]]);
  }
  // A native chapter is a *whole* anchor chapter only when no other native chapter shares that anchor chapter.
  const whole = (c: number, [a, b]: [number, number]): Ref => {
    const shared = (idx?.anchor.get(`${book}.${c}`) ?? []).some((r) => r[1] !== nativeChapter);
    return shared ? { book, c1: c, v1: a, c2: c, v2: b } : { book, c1: c, c2: c };
  };
  return [...by.entries()].sort((x, y) => x[0] - y[0]).map(([c, range]) => ({ ref: whole(c, range), exact: !note }));
}
