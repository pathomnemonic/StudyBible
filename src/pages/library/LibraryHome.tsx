import NoteBacklinks from '../../components/NoteBacklinks';
import SafetyCopies from '../../components/SafetyCopies';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLiveQuery } from '../../lib/live';
import { db, TRASH_DAYS, type Collection, type Note, type Target } from '../../db/db';
import { collectionSummary, copyOfCollection, copyOfNote, collectionTags, hasTag, matchesCollection, matchesNote, sortCollections, sortNotes, type CollectionSort, type NoteSort } from '../../lib/collectionsView';
import DataHealth from './DataHealth';
import PinnedRecent from '../../components/PinnedRecent';
import PinButton from '../../components/PinButton';
import { recordOpened } from '../../lib/pins';
import NoteEditor, { targetLabel } from '../../components/NoteEditor';
import RefLink from '../../components/RefLink';
import { renderMarkdown } from '../../lib/markdown';
import { formatRef, parseRefId, parseRefs, refId } from '../../lib/refs';
import { resolvePlanReferences } from '../../lib/planReferences';
import type { CountsEdition } from '../../lib/refCheck';
import { useEditions } from '../../data/EditionsContext';
import { decryptBackup, encryptBackup, isEncryptedBackup } from '../../db/crypto';
import { newCard } from '../../lib/srs';
import { chapterKeysOf, download, exportCollections, importCollections, exportAll, exportMarks, exportNotesMarkdown, importAll, previewImport } from '../../db/ops';
import { useSettings } from '../../lib/store';
import { fold } from '../../search/engine';
import { BOOK_ORDER } from '../../lib/canon';
import GraphPage from './GraphPage';
import { targetLink } from '../../lib/collections';
import { restoreFromTrash } from '../../lib/trash';
import { isoToday } from '../../lib/day';

/** Serialized fresh record writes for collections, so rapid edits cannot revert each other. */
let collectionWriteChain: Promise<unknown> = Promise.resolve();
export function updateCollectionRecord(id: number, makePatch: (fresh: Collection) => Partial<Collection>): Promise<unknown> {
  collectionWriteChain = collectionWriteChain.then(async () => { const fresh = await db.collections.get(id); if (!fresh) return; await db.collections.put({ ...fresh, ...makePatch(fresh), updatedAt: Date.now() }); });
  return collectionWriteChain;
}

type Tab = 'notes' | 'graph' | 'highlights' | 'bookmarks' | 'collections' | 'review' | 'xrefs' | 'saved' | 'history' | 'export' | 'trash';
const TABS: [Tab, string][] = [['notes', 'Notes'], ['highlights', 'Highlights'], ['bookmarks', 'Bookmarks'], ['collections', 'Collections'], ['review', 'Review']];
const MORE: [Tab, string][] = [['graph', 'Knowledge graph'], ['xrefs', 'Connections'], ['saved', 'Saved'], ['history', 'History'], ['trash', 'Recently deleted'], ['export', 'Export and backup']];

import ReviewTab from './ReviewTab';
import { resolveNoteLinks } from '../../lib/noteLinks';
export default function LibraryHome() {
  const loc = useLocation();
  const nav = useNavigate();
  const noteIdFromUrl = /\/library\/notes\/(\d+)/.exec(loc.pathname)?.[1];
  const tabFromUrl = (): Tab => { const v = new URLSearchParams(loc.search).get('tab'); return [...TABS, ...MORE].some(([k]) => k === v) ? (v as Tab) : 'notes'; };
  const [tab, setTab] = useState<Tab>(tabFromUrl);
  useEffect(() => { setTab(tabFromUrl()); }, [loc.search]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="page">
      <h1>Notes</h1>
      <p className="lede">Your notes, highlights, bookmarks and collections. Private to this device unless you sign in to sync or export them.</p>
      <PinnedRecent />
      <div className="tabbar"><div className="tabs-inner" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); if (noteIdFromUrl) nav('/library'); }}>{l}</button>)}</div>
        <select className="tab-more" aria-label="More" value={MORE.some(([k]) => k === tab) ? tab : ''} onChange={(e) => { if (e.target.value) { setTab(e.target.value as Tab); if (noteIdFromUrl) nav('/library'); } }}>
          <option value="">More…</option>
          {MORE.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      {tab === 'notes' && <Notes openId={noteIdFromUrl ? +noteIdFromUrl : undefined} />}
      {tab === 'graph' && <GraphPage />}
      {tab === 'highlights' && <Highlights />}
      {tab === 'bookmarks' && <Bookmarks />}
      {tab === 'collections' && <Collections />}
      {tab === 'review' && <ReviewTab />}
      {tab === 'xrefs' && <UserXrefs />}
      {tab === 'saved' && <Saved />}
      {tab === 'history' && <History />}
      {tab === 'trash' && <Trash />}
      {tab === 'export' && <ExportTab />}
    </div>
  );
}

function Notes({ openId }: { openId?: number }) {
  const notes = useLiveQuery(() => db.notes.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const folders = useLiveQuery(() => db.folders.toArray(), []) ?? [];
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const [folder, setFolder] = useState<number | '' | 'none'>('');
  const [kind, setKind] = useState('');
  const [timeline, setTimeline] = useState(false);
  const [sort, setSort] = useState<NoteSort>('updated');
  const collections = useLiveQuery(() => db.collections.toArray(), []) ?? [];
  const [editing, setEditing] = useState<Note | 'new' | 'question' | null>(null);
  const [dismissedId, setDismissedId] = useState<number | undefined>(undefined);
  useEffect(() => { setDismissedId(undefined); }, [openId ]);
  const opened = openId && dismissedId !== openId ? notes.find((n) => n.id === openId) : undefined;
  const tags = useMemo(() => [...new Set(notes.flatMap((n) => n.tags))].sort(), [notes]);
  const list = sortNotes(notes, sort).filter((n) => (!q || fold(`${n.title ?? ''} ${n.body} ${n.tags.join(' ')} ${n.targets.map(targetLabel).join(' ')}`).includes(fold(q))) && (!tag || n.tags.includes(tag)) && (folder === '' || (folder === 'none' ? !n.folderId : n.folderId === folder)) && (!kind || n.kind === kind));
  return (
    <>
      <div className="row" style={{ marginBottom: 8 }}>
        <input type="search" placeholder="Search notes…" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 160 }} aria-label="Search notes" />
        <select value={sort} onChange={(e) => setSort(e.target.value as NoteSort)} aria-label="Sort notes"><option value="updated">Recently changed</option><option value="created">Newest first</option><option value="title">Title A to Z</option></select>
        <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Kind"><option value="">All kinds</option>{['note', 'question', 'study', 'prayer'].map((k) => <option key={k}>{k}</option>)}</select>
        <select value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Tag"><option value="">Any tag</option>{tags.map((t) => <option key={t} value={t}>#{t}</option>)}</select>
        <select value={folder} onChange={(e) => setFolder(e.target.value === 'none' ? 'none' : e.target.value ? +e.target.value : '')} aria-label="Folder"><option value="">Any folder</option><option value="none">Not in a folder (inbox)</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
        <button className="btn small" onClick={() => { const n = prompt('Folder name'); if (n) db.folders.add({ name: n, createdAt: Date.now() }); }}>+ Folder</button>
        <button className="btn" onClick={() => setEditing('question')}>Add a question</button>
        <button className="btn primary" onClick={() => setEditing('new')}>New note</button>
      </div>
      {(() => {
        const due = notes.filter((n) => n.revisitAt && n.revisitAt <= Date.now());
        return due.length > 0 && (
          <div className="card" role="status">
            <h3>To revisit ({due.length})</h3>
            <ul className="list">{due.map((n) => <li key={n.id} className="row between"><span>{n.title || n.body.slice(0, 70)} <span className="muted small">· you set {new Date(n.revisitAt!).toLocaleDateString()}</span></span><span className="row" style={{ gap: 6 }}><button className="btn small" onClick={() => setEditing(n)}>Open</button><button className="btn small" onClick={() => db.notes.update(n.id!, { revisitAt: undefined })}>Done</button></span></li>)}</ul>
          </div>
        );
      })()}
      <div className="row" style={{ marginBottom: 6 }}>
        <button className="btn small" aria-pressed={timeline} onClick={() => setTimeline(!timeline)}>{timeline ? 'Back to the list' : 'Timeline: how my thinking changed'}</button>
        {timeline && <span className="muted small">Choose a tag to follow one theme through time.</span>}
      </div>
      {timeline && (
        <section className="card" aria-label="Timeline of my notes">
          <h3>{tag ? `#${tag}` : 'All notes'}, oldest first</h3>
          {list.length === 0 && <p className="muted">No notes match.</p>}
          <ol className="list">
            {[...list].sort((a, b) => a.createdAt - b.createdAt).map((n) => (
              <li key={n.id}>
                <strong>{new Date(n.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</strong>{' '}
                {n.kind === 'question' ? '(question) ' : ''}{n.title || n.body.slice(0, 120)}
                {n.updatedAt - n.createdAt > 86400000 && <span className="muted small"> · revised {new Date(n.updatedAt).toLocaleDateString()}</span>}
              </li>
            ))}
          </ol>
        </section>
      )}
      {list.length === 0 && (
        <div className="empty-hero">
          <h2>Your notes will gather here</h2>
          <p>Tap any verse in the reader, then the note icon, and what you write is kept with that verse. You can also note a Father’s comment, a Catechism paragraph or a whole chapter.</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <Link className="btn primary" to="/read">Open the Bible</Link>
            <Link className="btn" to="/study">Browse study tools</Link>
          </div>
        </div>
      )}
      {!timeline && list.map((n) => (
        <div className="card" key={n.id}>
          <div className="row between"><h3>{n.pinned ? '📌 ' : ''}{n.title || (n.kind === 'question' ? 'Question' : 'Note')}</h3><span className="chip">{n.kind}</span></div>
          <div className="chips">{n.targets.map((t, i) => <TargetChip key={i} t={t} />)}</div>
          <div className="md" dangerouslySetInnerHTML={{ __html: renderMarkdown(resolveNoteLinks(n.body, notes)) }} />
          <NoteBacklinks note={n} />
          <div className="chips">{n.tags.map((t) => <span className="chip" key={t}>#{t}</span>)}{n.folderId && <span className="chip">📁 {folders.find((f) => f.id === n.folderId)?.name}</span>}</div>
          <div className="row" style={{ marginTop: 6 }}><button className="btn small" onClick={() => { setEditing(n); recordOpened({ kind: 'note', id: String(n.id), title: n.title || n.body.split('\n')[0].slice(0, 50) || 'Note', to: `/library/notes/${n.id}` }); }}>Edit</button><button className="btn small" onClick={async () => { const c = copyOfNote(n); await db.notes.add({ ...c, chapterKeys: chapterKeysOf(c.targets) } as never); }}>Duplicate</button><button className="btn small" aria-pressed={!!n.pinned} onClick={() => db.notes.update(n.id!, { pinned: !n.pinned })}>{n.pinned ? 'Unpin' : 'Pin'}</button><span className="muted small">{new Date(n.updatedAt).toLocaleDateString()}</span></div>
        </div>
      ))}
      {q.trim() && (() => { const hit = collections.filter((c) => matchesCollection(c, q, targetLabel)); return hit.length > 0 && <section className="card" aria-label="Collections that match"><h3>Collections that match “{q.trim()}” ({hit.length})</h3><ul className="list">{hit.map((c) => <li key={c.id}><Link to={`/collection/${c.id}`}>{c.name}</Link> <span className="muted small">{collectionSummary(c)}</span></li>)}</ul></section>; })()}
      {(editing || opened) && <NoteEditor note={editing && typeof editing === 'object' ? editing : opened} kind={editing === 'question' ? 'question' : 'note'} onClose={() => { setEditing(null); if (opened) setDismissedId(opened.id); }} />}
    </>
  );
}

export function TargetChip({ t }: { t: Target }) {
  if (t.type === 'passage') {
    const r = parseRefId(t.ref);
    return r ? <span className="chip"><RefLink refv={r} /></span> : null;
  }
  const l = targetLink(t);
  if (l.to) return <Link className="chip" to={l.to}>{targetLabel(t)}</Link>;
  if (l.url) return <a className="chip" href={l.url} target="_blank" rel="noreferrer">{targetLabel(t)}</a>;
  return <span className="chip">{targetLabel(t)}</span>;
}

function Highlights() {
  const hs = useLiveQuery(() => db.highlights.toArray(), []) ?? [];
  const [color, setColor] = useState('');
  const list = hs.filter((h) => !color || h.color === color).sort((a, b) => BOOK_ORDER[a.book] - BOOK_ORDER[b.book] || a.c - b.c);
  return (
    <>
      <div className="chips" style={{ marginBottom: 8 }}>
        <button className={`chip${!color ? ' sel' : ''}`} onClick={() => setColor('')}>All</button>
        {['yellow', 'green', 'blue', 'pink', 'orange', 'purple'].map((c) => <button key={c} className={`chip${color === c ? ' sel' : ''}`} onClick={() => setColor(c)} style={{ borderLeft: `10px solid var(--hl-${c})` }}>{c}</button>)}
      </div>
      {list.length === 0 && <div className="empty-hero"><h2>No highlights yet</h2><p>Select a verse in the reader and choose a color to mark it. Highlights stay with the verse in every translation.</p><Link className="btn primary" to="/read">Open the Bible</Link></div>}
      <ul className="list">
        {list.map((h) => { const r = parseRefId(h.ref)!; return <li key={h.id} className="row between"><span><span className="chip" style={{ background: `var(--hl-${h.color})` }}>&nbsp;</span> <RefLink refv={r} /></span><span className="row" style={{ gap: 6 }}><button className="btn small ghost" onClick={async () => { if (!(await db.memory.where('ref').equals(h.ref).count())) await db.memory.add({ ref: h.ref, ...newCard(), createdAt: Date.now() } as any); }}>Memorize</button><button className="btn small ghost" onClick={() => db.highlights.delete(h.id!)}>Remove</button></span></li>; })}
      </ul>
    </>
  );
}

function Bookmarks() {
  const bs = useLiveQuery(() => db.bookmarks.orderBy('createdAt').reverse().toArray(), []) ?? [];
  return (
    <>
      {bs.length === 0 && <div className="empty-hero"><h2>No bookmarks yet</h2><p>Select a verse and tap the bookmark icon to keep your place.</p><Link className="btn primary" to="/read">Open the Bible</Link></div>}
      <ul className="list">
        {bs.map((b) => { const r = parseRefId(b.ref)!; return <li key={b.id} className="row between"><span><RefLink refv={r} /> <span className="chip">{b.kind === 'later' ? 'study later' : 'bookmark'}</span></span><span className="row"><button className="btn small ghost" onClick={() => db.bookmarks.update(b.id!, { kind: b.kind === 'later' ? 'bookmark' : 'later' })}>{b.kind === 'later' ? 'Make bookmark' : 'Study later'}</button><button className="btn small ghost" onClick={() => db.bookmarks.delete(b.id!)}>Remove</button></span></li>; })}
      </ul>
    </>
  );
}

export const COLLECTION_TEMPLATES: { name: string; description: string; refs: string[] }[] = [
  { name: 'The Eucharist in Scripture', description: 'Where the New Testament speaks of the bread and the cup.', refs: ['John 6:51-58', 'Luke 22:14-20', '1 Corinthians 11:23-29', 'Luke 24:13-35'] },
  { name: 'Marian passages', description: 'The Gospel passages about Mary.', refs: ['Luke 1:26-38', 'Luke 1:39-56', 'John 2:1-11', 'John 19:25-27'] },
  { name: 'The Passion in John', description: 'From the garden to the tomb.', refs: ['John 18:1-11', 'John 19:1-16', 'John 19:17-30', 'John 19:38-42'] },
  { name: 'The Beatitudes and works of mercy', description: 'How Jesus describes blessedness and judgment.', refs: ['Matthew 5:1-12', 'Matthew 25:31-46'] },
  { name: 'Prayers in Scripture', description: 'The Our Father and the great canticles of the Gospels.', refs: ['Matthew 6:9-13', 'Luke 1:46-55', 'Luke 1:68-79', 'Luke 2:29-32'] },
  { name: 'Psalms for a hard day', description: 'Psalms of trust, lament and confidence.', refs: ['Psalm 23', 'Psalm 27', 'Psalm 46', 'Psalm 91', 'Psalm 121', 'Psalm 130'] },
  { name: 'The call of the first disciples', description: 'Four accounts of being called.', refs: ['Matthew 4:18-22', 'Mark 1:16-20', 'Luke 5:1-11', 'John 1:35-51'] },
];

async function startTemplate(t: { name: string; description: string; refs: string[] }, editions: CountsEdition[]) {
  const refs = [];
  for (const r of t.refs) { const p = parseRefs(r); if (!p.ok) return { ok: false as const, reason: p.error }; refs.push(...p.refs.map((x) => x.ref)); }
  const checked = resolvePlanReferences(refs, editions);
  if (!checked.ok) return checked;
  const items: Target[] = checked.refs.map((ref) => ({ type: 'passage', ref: refId(ref) }));
  await db.collections.add({ name: t.name, description: t.description, items, createdAt: Date.now(), updatedAt: Date.now() } as never);
  return { ok: true as const };
}

function Collections() {
  const { editions } = useEditions();
  const all = useLiveQuery(() => db.collections.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<CollectionSort>('updated');
  const [tag, setTag] = useState('');
  const allNotes = useLiveQuery(() => db.notes.toArray(), []) ?? [];
  const tags = collectionTags(all);
  const cs = sortCollections(all, sort).filter((c) => matchesCollection(c, q, targetLabel) && hasTag(c, tag));
  const saved = useLiveQuery(() => db.saved.toArray(), []) ?? [];
  const [name, setName] = useState('');
  const [fileMsg, setFileMsg] = useState('');
  const [passMsg, setPassMsg] = useState('');
  const [adding, setAdding] = useState<Record<number, string>>({});
  const add = async (c: Collection, t: Target) => updateCollectionRecord(c.id!, (fresh) => ({ items: [...fresh.items, t] }));
  const addPassages = async (c: Collection, raw: string) => {
    const parsed = parseRefs(raw);
    if (!parsed.ok) { setPassMsg(parsed.error); return; }
    const checked = resolvePlanReferences(parsed.refs.map((x) => x.ref), editions);
    if (!checked.ok) { setPassMsg(`Passage not added: ${checked.reason}. English/KJV numbering is stored only when its Vulgate anchor is exact.`); return; }
    const freshNow = (await db.collections.get(c.id!)) ?? c;
    const existing = new Set(freshNow.items.filter((x): x is Extract<Target, { type: 'passage' }> => x.type === 'passage').map((x) => x.ref));
    const targets = checked.refs.map((ref) => refId(ref)).filter((ref) => !existing.has(ref)).map((ref) => ({ type: 'passage' as const, ref }));
    if (!targets.length) { setPassMsg('Those passages are already in this collection.'); return; }
    await updateCollectionRecord(c.id!, (fresh) => ({ items: [...fresh.items, ...targets.filter((tg) => !fresh.items.some((x) => x.type === 'passage' && x.ref === tg.ref))] }));
    setPassMsg('Added verified passage references.');
  };
  return (
    <>
      <div className="row" style={{ marginBottom: 10 }}>
        <input type="text" placeholder="New collection (e.g. Eucharist, Questions on Romans)" value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1 }} />
        <button className="btn primary" onClick={async () => { if (name.trim()) { await db.collections.add({ name: name.trim(), items: [], createdAt: Date.now(), updatedAt: Date.now() }); setName(''); } }}>Create</button>
      </div>
      <div className="row" style={{ marginBottom: 10 }}>
        <select aria-label="Start from a template" value="" onChange={async (e) => { const t = COLLECTION_TEMPLATES.find((x) => x.name === e.target.value); if (t) { const result = await startTemplate(t, editions); setPassMsg(result.ok ? `Created ${t.name}.` : `Template not created: ${result.reason}. Nothing was saved.`); } }}>
          <option value="">Start from a template…</option>
          {COLLECTION_TEMPLATES.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
        </select>
        <span className="muted small">Scripture passages only; add or remove anything afterwards.</span>
      </div>
      <div className="row" style={{ marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
        <button className="btn small" disabled={!all.length} onClick={async () => download('studybible-collections.json', await exportCollections())}>Save all collections to a file</button>
        <label className="btn small" style={{ cursor: 'pointer' }}>Import collections from a file<input type="file" accept="application/json,.json" aria-label="Import collections from a file" style={{ display: 'none' }} onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { const r = await importCollections(await f.text()); setFileMsg(`Imported: ${r.added} new, ${r.merged} merged into ones you already have (nothing is duplicated).`); } catch (er) { setFileMsg((er as Error).message); } }} /></label>
      </div>
      {fileMsg && <p className="notice" role="status">{fileMsg}</p>}
      {passMsg && <p className="notice" role="status">{passMsg}</p>}
      {all.length > 1 && <div className="row" style={{ marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
        <select aria-label="Sort collections" value={sort} onChange={(e) => setSort(e.target.value as CollectionSort)}><option value="updated">Recently changed</option><option value="created">Newest first</option><option value="name">Name A to Z</option><option value="size">Most items</option></select>
        {tags.length > 0 && <select aria-label="Show collections with this tag" value={tag} onChange={(e) => setTag(e.target.value)}><option value="">Any tag</option>{tags.map((t) => <option key={t} value={t}>{t}</option>)}</select>}
      </div>}
      {all.length > 3 && <div className="row" style={{ marginBottom: 10 }}><input type="search" aria-label="Search your collections" placeholder="Search collections (name, tags, description, passages)" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1 }} /></div>}
      {cs.map((c) => (
        <div className="card" key={c.id}>
          <div className="row between"><h3><Link to={`/collection/${c.id}`}>{c.name}</Link> <span className="muted small">{collectionSummary(c)}{c.tags?.length ? ` · ${c.tags.join(', ')}` : ''} · changed {new Date(c.updatedAt).toLocaleDateString()}</span></h3><span className="row"><PinButton entry={{ kind: 'collection', id: c.uid ?? String(c.id), title: c.name, to: `/collection/${c.id}` }} /><button className="btn small" onClick={() => db.collections.add(copyOfCollection(c) as never)}>Duplicate</button><button className="btn small danger" onClick={() => confirm('Delete this collection (its items are not deleted elsewhere)?') && db.collections.delete(c.id!)}>Delete</button></span></div>
          <div className="chips">{c.items.map((t, i) => <span key={i}><TargetChip t={t} /> <button aria-label="Remove item" style={{ border: 0, background: 'none' }} onClick={() => { const target = c.items[i]; void updateCollectionRecord(c.id!, (fresh) => ({ items: fresh.items.filter((x) => x !== target) })); }}>×</button></span>)}</div>
          {c.items.length === 0 && <div className="empty">Nothing in this collection yet. Open any Bible passage and use “Add to collection”, or save a reading from the Pray section.</div>}
          <div className="row" style={{ marginTop: 6 }}>
            <input type="text" placeholder="Add passage, e.g. John 6:51-58" value={adding[c.id!] ?? ''} onChange={(e) => setAdding({ ...adding, [c.id!]: e.target.value })} onKeyDown={async (e) => { if (e.key === 'Enter') { const raw = adding[c.id!] ?? ''; await addPassages(c, raw); } }} style={{ flex: 1 }} aria-label="Add passage to collection" />
            {saved.length > 0 && <select aria-label="Add a saved item" value="" onChange={(e) => { const s = saved.find((x) => x.id === +e.target.value); if (s) add(c, s.type === 'catechism' ? { type: 'catechism', para: +s.key.split(':')[1], label: s.label } : { type: 'commentary', itemId: s.key, label: s.label, url: s.url }); }}><option value="">Add saved item…</option>{saved.map((s) => <option key={s.id} value={s.id}>{s.label.slice(0, 50)}</option>)}</select>}
          </div>
        </div>
      ))}
      {q.trim() && (() => { const hit = allNotes.filter((n) => matchesNote(n, q, targetLabel)).slice(0, 8); return hit.length > 0 && <section className="card" aria-label="Notes that match"><h3>Notes that match “{q.trim()}”</h3><ul className="list">{hit.map((n) => <li key={n.id}><Link to={`/library/notes/${n.id}`}>{n.title || n.body.slice(0, 60) || 'Note'}</Link></li>)}</ul></section>; })()}
      {all.length > 0 && cs.length === 0 && <div className="empty">No collection matches that search.</div>}
      {all.length === 0 && <div className="empty">Collections gather passages, readings, Catechism paragraphs and notes around a topic.</div>}
    </>
  );
}

function UserXrefs() {
  const { editions } = useEditions();
  const xs = useLiveQuery(() => db.userXrefs.toArray(), []) ?? [];
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [c, setC] = useState('');
  const [err, setErr] = useState('');
  const add = async () => {
    const pa = parseRefs(a);
    const pb = parseRefs(b);
    if (!pa.ok || !pb.ok) return setErr('Check both passages.');
    if (pa.refs.length !== 1 || pb.refs.length !== 1) return setErr('Enter one passage in each field.');
    const from = resolvePlanReferences([pa.refs[0].ref], editions);
    const to = resolvePlanReferences([pb.refs[0].ref], editions);
    if (!from.ok || !to.ok) return setErr(`Connection not saved: ${!from.ok ? from.reason : to.ok ? 'the reference could not be verified' : to.reason}. Both passages need exact Vulgate anchors.`);
    setErr('');
    await db.userXrefs.add({ from: refId(from.refs[0]), to: refId(to.refs[0]), comment: c, createdAt: Date.now() });
    setA(''); setB(''); setC('');
  };
  return (
    <>
      <p className="muted small">Personal cross-references connect any two passages with a note of your own. They appear only to you.</p>
      <div className="row" style={{ marginBottom: 8 }}>
        <input type="text" placeholder="From, e.g. Gen 22" value={a} onChange={(e) => setA(e.target.value)} /><input type="text" placeholder="To, e.g. Heb 11:17-19" value={b} onChange={(e) => setB(e.target.value)} /><input type="text" placeholder="Why? (optional)" value={c} onChange={(e) => setC(e.target.value)} style={{ flex: 1 }} /><button className="btn primary" onClick={add}>Connect</button>
      </div>
      {err && <div className="notice">{err}</div>}
      <ul className="list">{xs.map((x) => <li key={x.id} className="row between"><span><RefLink id={x.from} /> ↔ <RefLink id={x.to} /> {x.comment && <span className="muted small"> — {x.comment}</span>}</span><button className="btn small ghost" onClick={() => db.userXrefs.delete(x.id!)}>Remove</button></li>)}</ul>
      {xs.length === 0 && <div className="empty">No connections of your own yet. In the study panel, “Connections” lets you link two passages that belong together.</div>}
    </>
  );
}

function Saved() {
  const items = useLiveQuery(() => db.saved.orderBy('createdAt').reverse().toArray(), []) ?? [];
  return (
    <>
      {items.length === 0 && <div className="empty">Saved readings, Catechism paragraphs and sections of the Fathers appear here.</div>}
      <ul className="list">{items.map((s) => <li key={s.id} className="row between"><span><span className="chip">{s.type}</span> {s.url ? <a href={s.url} target={s.url.startsWith('#') ? undefined : '_blank'} rel="noreferrer">{s.label}</a> : s.label}</span><button className="btn small ghost" onClick={() => db.saved.delete(s.id!)}>Remove</button></li>)}</ul>
    </>
  );
}

const HIST_KINDS: [string, string][] = [['all', 'Everything'], ['read', 'Bible chapters'], ['work', 'Read tab'], ['catechism', 'Catechism'], ['episode', 'Listening'], ['video', 'Videos']];

function History() {
  const hs = useLiveQuery(() => db.history.orderBy('ts').reverse().limit(400).toArray(), []) ?? [];
  const nav = useNavigate();
  const [kind, setKind] = useState('all');
  const list = hs.filter((h) => h.type !== 'finished' && (kind === 'all' || h.type === kind)).slice(0, 100);
  const label = HIST_KINDS.find((k) => k[0] === kind)![1];
  const open = (h: (typeof hs)[number]) => {
    if (h.type === 'read') { const r = parseRefId(h.ref); if (r) nav(`/read/dra/${r.book}/${r.c1}`); }
    else if (h.type === 'work') nav(`/study/works/${h.ref}`);
    else if (h.type === 'episode') nav(`/listen/episode/${h.ref}`);
    else if (h.type === 'catechism') nav(`/study/catechism/${h.ref}`);
    else if (h.type === 'video') window.open(`https://www.youtube.com/watch?v=${h.ref}`, '_blank', 'noreferrer');
  };
  const clear = () => {
    if (kind === 'all') { if (confirm('Clear all of your history? Your notes, highlights, bookmarks and shelves are kept.')) void db.history.clear(); }
    else if (confirm(`Clear ${label.toLowerCase()} history?`)) void db.history.where('type').equals(kind).delete();
  };
  return (
    <>
      <div className="tabbar" role="tablist">{HIST_KINDS.map(([k, l]) => <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)}>{l}</button>)}</div>
      <div className="row between"><span className="muted small">Latest 100 items. Remove any one with ✕.</span><button className="btn small" onClick={clear} disabled={!list.length}>{kind === 'all' ? 'Clear all history' : `Clear ${label.toLowerCase()}`}</button></div>
      {list.length === 0 && <div className="empty">Nothing here.</div>}
      <ul className="list">
        {list.map((h) => (
          <li key={h.id} className="row between">
            <span><button className="btn ghost" style={{ padding: 0 }} onClick={() => open(h)}>{h.label}</button> <span className="muted small">{new Date(h.ts).toLocaleString()}</span></span>
            <button className="icon-btn" aria-label={`Remove ${h.label} from history`} onClick={() => db.history.delete(h.id!)}>✕</button>
          </li>
        ))}
      </ul>
      <h3 className="h-sm" style={{ marginTop: 18 }}>Other things the app remembers</h3>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button className="btn small" onClick={() => confirm('Forget where you stopped in podcasts and audiobooks?') && db.episodeProgress.clear()}>Clear listening progress</button>
        <button className="btn small" onClick={() => confirm('Forget your place in every Read-tab work? Your shelves, ratings and notes are kept.') && db.libraryProgress.toCollection().modify((p) => { p.section = '0'; delete p.seen; delete p.scroll; })}>Clear reading places</button>
        <button className="btn small" onClick={() => db.recentSearches.clear()}>Clear recent searches</button>
        <button className="btn small" onClick={() => confirm('Clear the up-next queue?') && db.queue.clear()}>Clear queue</button>
      </div>
    </>
  );
}

/** export only the notes that carry one tag, with their Scripture references kept */
function NotesByTag() {
  const notes = useLiveQuery(() => db.notes.toArray(), []) ?? [];
  const tags = [...new Set(notes.flatMap((n) => n.tags))].sort();
  const [t, setT] = useState('');
  if (!tags.length) return null;
  return (
    <span className="row" style={{ gap: 6 }}>
      <select aria-label="Export only notes with this tag" value={t} onChange={(e) => setT(e.target.value)}><option value="">Only notes tagged…</option>{tags.map((x) => <option key={x} value={x}>#{x}</option>)}</select>
      <button className="btn" disabled={!t} onClick={async () => download(`studybible-notes-${t}.md`, await exportNotesMarkdown({ tag: t }), 'text/markdown')}>Export these (Markdown)</button>
    </span>
  );
}

function ExportTab() {
  const [msg, setMsg] = useState('');
  const [pending, setPending] = useState<{ text: string; counts: Record<string, number>; at?: string } | null>(null);
  const [s, set] = useSettings();
  const [pw, setPw] = useState('');
  const [locked, setLocked] = useState<string | null>(null);
  const [unlockPw, setUnlockPw] = useState('');
  const showFile = (text: string) => { const p = previewImport(text); setPending({ text, counts: p.counts, at: p.exportedAt }); setMsg(''); };
  const daysSince = s.lastBackup ? Math.floor((Date.now() - s.lastBackup) / 86400000) : null;
  return (
    <>
      <SafetyCopies />
      <DataHealth />
      <div className="card">
        <h3>Export (backup)</h3>
        <p className="muted">Your data lives on this device. The JSON file contains everything (notes, highlights, bookmarks, collections, journal, plans, memorization, listening progress) and can be re-imported on any device; the other formats are readable copies for other apps. Scripture links use stable Vulgate-anchored ids, so they keep working across translations.</p>
        <div className="row">
          <button className="btn primary" onClick={async () => { download(`studybible-export-${isoToday()}.json`, await exportAll()); set({ lastBackup: Date.now() }); }}>Export everything (JSON)</button>
          <span className="row" style={{ gap: 6 }}>
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password (8+ characters)" aria-label="Password for a protected backup" autoComplete="new-password" />
            <button className="btn" disabled={pw.length < 8} onClick={async () => { try { download(`studybible-protected-${isoToday()}.json`, await encryptBackup(await exportAll(), pw)); set({ lastBackup: Date.now() }); setPw(''); setMsg('Protected backup saved. Keep the password: it cannot be recovered.'); } catch (err: any) { setMsg(err.message); } }}>Export with a password</button>
          </span>
          <button className="btn" onClick={async () => { const ex = await import('../../db/exporters'); if (!(await ex.printNotes())) setMsg('The print window was blocked. Allow pop-ups for this site and try again.'); }}>Notes (PDF: opens print, choose “Save as PDF”)</button>
          <button className="btn" onClick={async () => { const ex = await import('../../db/exporters'); const bytes = await ex.notesEpub(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/epub+zip' })); a.download = 'studybible-notes.epub'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }}>Notes (e-book, EPUB)</button>
          <button className="btn" onClick={async () => { const ex = await import('../../db/exporters'); const bytes = await ex.studyVault(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/zip' })); a.download = 'studybible-vault.zip'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }}>Study vault (Markdown files, for Obsidian)</button>
          <button className="btn" onClick={async () => download('studybible-notes.md', await exportNotesMarkdown(), 'text/markdown')}>Notes (Markdown)</button>
          <NotesByTag />
          <button className="btn" onClick={async () => download('studybible-marks.csv', await exportMarks('csv'), 'text/csv')}>Highlights and bookmarks (CSV)</button>
          <button className="btn" onClick={async () => download('studybible-marks.md', await exportMarks('md'), 'text/markdown')}>Highlights and bookmarks (Markdown)</button>
        </div>
        <p className="small" style={{ marginBottom: 0 }}>{daysSince === null ? 'You have not made a backup from this device yet.' : `Last backup: ${daysSince === 0 ? 'today' : `${daysSince} day${daysSince === 1 ? '' : 's'} ago`}.`}</p>
        <label className="row" style={{ marginTop: 6 }}>Remind me to back up
          <select value={s.backupEveryDays} onChange={(e) => set({ backupEveryDays: +e.target.value })} aria-label="Backup reminder">
            <option value={0}>never</option><option value={7}>every week</option><option value={30}>every month</option><option value={90}>every 3 months</option>
          </select>
        </label>
      </div>
      <div className="card">
        <h3>Import</h3>
        <p className="muted small">Choose a file to see what it contains before anything changes. Merging adds the file’s items to what is here and never duplicates items you already have; replacing erases this device’s data first.</p>
        <input type="file" accept="application/json" aria-label="Export file to import" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const text = await f.text(); setLocked(null); if (isEncryptedBackup(text)) { setLocked(text); setPending(null); setMsg('This backup is protected. Enter its password to see what it contains.'); } else showFile(text); } catch (err: any) { setPending(null); setMsg(err.message); } }} />
        {locked && <div className="row" style={{ marginTop: 6, gap: 6 }}><input type="password" value={unlockPw} onChange={(e) => setUnlockPw(e.target.value)} placeholder="Backup password" aria-label="Backup password" /><button className="btn" onClick={async () => { try { showFile(await decryptBackup(locked, unlockPw)); setLocked(null); setUnlockPw(''); } catch (err: any) { setMsg(err.message); } }}>Unlock</button></div>}
        {pending && (
          <div style={{ marginTop: 8 }}>
            <p className="small">This file{pending.at ? ` (exported ${pending.at.slice(0, 10)})` : ''} contains: {Object.entries(pending.counts).map(([k, v]) => `${v} ${k}`).join(', ') || 'nothing'}.</p>
            <div className="row">
              <button className="btn primary" onClick={async () => { setMsg(`Imported ${await importAll(pending.text, 'merge')} items.`); setPending(null); }}>Merge into this device</button>
              <button className="btn" onClick={async () => { if (confirm('Replace everything on this device with the file’s contents?\n\nYour current data will first be saved to a file in your downloads, so you can undo this.' + (await import('../../sync/replaceWarning')).replaceSyncWarning())) { download(`studybible-before-restore-${isoToday()}.json`, await exportAll()); setMsg(`Imported ${await importAll(pending.text, 'replace')} items.`); setPending(null); } }}>Replace everything</button>
              <button className="btn ghost" onClick={() => setPending(null)}>Cancel</button>
            </div>
          </div>
        )}
        {msg && <p className="small" role="status">{msg}</p>}
      </div>
      <div className="card">
        <h3>Privacy</h3>
        <p className="muted small">Nothing leaves this device unless you sign in to a sync server you choose. On the public website, the app can send anonymous error reports and page counts, which Settings can turn off. You can switch off all server contact:</p>
        <label className="row"><input type="checkbox" checked={s.localOnly} onChange={(e) => { set({ localOnly: e.target.checked }); setTimeout(() => location.reload(), 200); }} /> Local-only mode (never contact a sync server; hides sign-in)</label>
      </div>
    </>
  );
}

/** Things deleted on this device in the last 30 days, kept only here (not synced) so a slip can be undone. */
function Trash() {
  const items = useLiveQuery(() => db.trash.orderBy('deletedAt').reverse().toArray(), []) ?? [];
  const label = (t: { tbl: string; data: any }) => t.data.title || (t.data.body ? String(t.data.body).slice(0, 80) : t.data.ref || t.data.name || t.tbl);
  const restore = (id: number) => restoreFromTrash(id);
  return (
    <section>
      <h2>Recently deleted</h2>
      <p className="muted small">Notes, journal entries, highlights, bookmarks, folders and collections you deleted on this device in the last {TRASH_DAYS} days. They are kept on this device only and are removed for good after that.</p>
      {items.length === 0 && <p className="muted">Nothing has been deleted lately.</p>}
      <ul className="list">
        {items.map((t) => (
          <li key={t.id} className="row between">
            <span><strong>{t.tbl}</strong> · {label(t)} <span className="muted small">· deleted {new Date(t.deletedAt).toLocaleDateString()}</span></span>
            <span className="row" style={{ gap: 6 }}>
              <button className="btn small" onClick={() => restore(t.id!)}>Restore</button>
              <button className="btn small" onClick={() => db.trash.delete(t.id!)}>Remove for good</button>
            </span>
          </li>
        ))}
      </ul>
      {items.length > 0 && <button className="btn small danger" onClick={() => confirm('Remove everything here permanently?') && db.trash.clear()}>Empty</button>}
    </section>
  );
}
