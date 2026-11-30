import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isoToday } from '../lib/day';
import { Link } from 'react-router-dom';
import { providers, type StudyItem } from '../study/providers';
import { getCccScripture } from '../data/ccc';
import { getJson } from '../data/loader';
import { anchorToNative } from '../lib/bibleText';
import type { EditionRecord } from '../data/loader';
import type { Ref } from '../lib/refs';
import { useSettings } from '../lib/store';
import { aboutShouldAutoOpen } from '../lib/readerPosition';

interface Mass { date: string; slot: string }
const SLOT: Record<string, string> = { first_reading: 'First reading', second_reading: 'Second reading', gospel: 'Gospel', responsorial_psalm: 'Psalm' };
const shortDate = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

/** Everything that puts this chapter in context, folded under one line: where it happens, where else it is told, when the Church reads it, and its key verses. */
/** `edition` and `nativeChapter` let the key verses be shown in the reader's own numbering: the Catechism cites verses in the Vulgate (anchor) numbering, which differs for the Psalms and a few other books. */
export default function ChapterCompanion({ book, anchorChapters, chapterRef, edition, nativeChapter }: { book: string; anchorChapters: number[]; chapterRef: Ref; edition?: EditionRecord; nativeChapter?: number }) {
  const [settings, setSettings] = useSettings();
  const [open, setOpen] = useState(false);
  const sumRef = useRef<HTMLElement>(null);
  const sumTop = useRef<number | null>(null);
  const touched = useRef(false);   // the reader opened or closed it themselves: leave it alone
  const [loaded, setLoaded] = useState(false);
  const [places, setPlaces] = useState<StudyItem[]>([]);
  const [related, setRelated] = useState<StudyItem[]>([]);
  const [mass, setMass] = useState<Mass[]>([]);
  const [keys, setKeys] = useState<{ v: number; n: number; c: number }[]>([]);
  const key = `${book}.${anchorChapters.join(',')}`;
  // the verse numbers as this translation numbers them; a verse that falls in another chapter of this translation is left out rather than mislanded
  const keyLinks = keys.flatMap((k) => { if (!edition) return [{ ...k, nv: k.v }]; const n = anchorToNative(edition, { book, c1: k.c, c2: k.c, v1: k.v, v2: k.v }); return n.v1 !== undefined && (nativeChapter === undefined || n.chapter === nativeChapter) ? [{ ...k, nv: n.v1 }] : []; });
  useEffect(() => {
    touched.current = false; setOpen(false); setLoaded(false); setPlaces([]); setRelated([]); setMass([]); setKeys([]);
    let live = true;
    providers.places([chapterRef]).then((l) => live && setPlaces(l.slice(0, 8))).catch(() => undefined);
    providers.parallels([chapterRef]).then((l) => live && setRelated(l.filter((x) => ['Gospel parallel', 'Parable', 'Miracle', 'Biblical theme', 'Prophecy', 'Fulfilment'].includes(x.kind ?? '')).slice(0, 6))).catch(() => undefined);
    getCccScripture(book).then((cites) => {
      if (!live) return;
      const m = new Map<string, { v: number; c: number; n: number }>();
      for (const [c1, v1, c2, v2, , q] of cites ?? []) if (c1 === c2 && anchorChapters.includes(c1) && q) for (let v = v1; v <= Math.min(v2, v1 + 5); v++) { const k = `${c1}.${v}`; const o = m.get(k); m.set(k, { v, c: c1, n: (o?.n ?? 0) + 1 }); }
      setKeys([...m.values()].sort((a, b) => b.n - a.n).slice(0, 4).sort((a, b) => a.c - b.c || a.v - b.v));
    });
    // the reader's own date, not UTC (in the Americas the UTC date is already tomorrow by late afternoon, which dropped today's Mass)
    const today = isoToday();
    const year = Number(today.slice(0, 4));
    Promise.all([import('../liturgy/readings'), ...[year, year + 1].map((y) => getJson<{ days: Record<string, { t: string; r: Record<string, string> }> }>(`lectionary/${y}.json`, true).catch(() => null))]).then(([{ massCites }, ...yrs]) => {
      if (!live) return;
      const out: Mass[] = [];
      for (const y of yrs) for (const [date, d] of Object.entries(y?.days ?? {}).sort()) {
        if (date < today || out.length >= 3) continue;
        for (const [slot, txt] of Object.entries(d.r)) {
          if (!SLOT[slot]) continue;
          // the Lectionary cites the Hebrew numbering (Psalm 23 is the Vulgate's 22): compare in the anchor numbering this page uses
          if (massCites(slot, txt, book, anchorChapters)) { out.push({ date, slot }); break; }
        }
      }
      setMass(out);
    }).finally(() => live && setLoaded(true));
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  // open by itself once there is something to show (and not before: an empty box is just noise)
  useEffect(() => {
    if (aboutShouldAutoOpen({ pref: settings.aboutChapter ?? 'auto', lastOpen: settings.aboutChapterOpen !== false, hasContent: !!(places.length || related.length || mass.length || keyLinks.length), touched: loaded ? touched.current : true, scrollY: window.scrollY })) setOpen(true);
  }, [loaded, places, related, mass, keys]); // eslint-disable-line react-hooks/exhaustive-deps
  // opening or closing it must not move what the reader is looking at: keep the summary line where it was on screen
  useLayoutEffect(() => {
    if (sumTop.current == null || !sumRef.current) return;
    const d = sumRef.current.getBoundingClientRect().top - sumTop.current;
    sumTop.current = null;
    if (Math.abs(d) > 1) window.scrollBy(0, d);
  }, [open]);
  return (
    <details className="chapter-companion" open={open} onToggle={(e) => { const o = (e.currentTarget as HTMLDetailsElement).open; if (o !== open) { touched.current = true; setOpen(o); setSettings({ aboutChapterOpen: o }); } }}>
      <summary ref={sumRef} onClick={() => { sumTop.current = sumRef.current?.getBoundingClientRect().top ?? null; }}>About this chapter: where, when and how it connects</summary>
      {open && (
        <div className="cc-body">
          {places.length > 0 && <div><span className="eyebrow">Where</span><div className="chips">{places.map((p) => <Link key={p.id} className="chip" to={p.internal ?? '/study/maps'}>{p.title}</Link>)}</div></div>}
          {related.length > 0 && <div><span className="eyebrow">Connected</span><div className="chips">{related.map((r) => <Link key={r.id} className="chip" to={r.internal ?? '/study/synopsis'} title={r.excerpt}>{r.kind === 'Gospel parallel' ? `${r.title}: ${(r.excerpt ?? '').replace('See also: ', '').split(' · ')[0] || 'also in other Gospels'}` : `${r.kind}: ${r.title}`}</Link>)}</div></div>}
          {mass.length > 0 && <div><span className="eyebrow">Read at Mass</span><div className="chips">{mass.map((m) => <Link key={m.date + m.slot} className="chip" to={`/pray/readings/${m.date}`}>{shortDate(m.date)} · {SLOT[m.slot]}</Link>)}</div></div>}
          {keyLinks.length > 0 && <div><span className="eyebrow">Key verses (quoted in the Catechism)</span><div className="chips">{keyLinks.map((k) => <Link key={`${k.c}.${k.v}`} className="chip" to={`?v=${k.nv}`} replace>verse {k.nv}</Link>)}</div></div>}
          {!places.length && !related.length && !mass.length && !keyLinks.length && <p className="muted small">Nothing to add for this chapter.</p>}
        </div>
      )}
    </details>
  );
}
