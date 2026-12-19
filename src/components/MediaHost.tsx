import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { closeHost, getState, subscribe } from '../lib/mediaHost';
import { loadYT, posOf, savePos } from '../lib/videoResume';

const POS_KEY = 'sb:host:pos';
type Pos = { x: number; y: number };
const loadPos = (): Pos | null => { try { const v = JSON.parse(localStorage.getItem(POS_KEY) || 'null'); return v && Number.isFinite(v.x) && Number.isFinite(v.y) ? v : null; } catch { return null; } };
const savePosition = (p: Pos | null) => { try { if (p) localStorage.setItem(POS_KEY, JSON.stringify(p)); else localStorage.removeItem(POS_KEY); } catch { /* private mode */ } };

const SIZE_KEY = 'sb:host:w';
const MIN_W = 180;
const loadW = (): number | null => { try { const v = Number(localStorage.getItem(SIZE_KEY)); return Number.isFinite(v) && v >= MIN_W ? v : null; } catch { return null; } };
const saveW = (w: number | null) => { try { if (w) localStorage.setItem(SIZE_KEY, String(Math.round(w))); else localStorage.removeItem(SIZE_KEY); } catch { /* private mode */ } };

const ytId = (src: string) => /youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})/.exec(src)?.[1];

/** The one player for videos and recordings opened inside pages. It sits over the page's box while that page is open and docks above the tab bar when you go elsewhere. */
export default function MediaHost() {
  const st = useSyncExternalStore(subscribe, getState);
  const item = st.item;
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const anchor = st.anchor;
  // where you have put the docked player (null: its usual corner)
  const [pos, setPos] = useState<Pos | null>(loadPos);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  // how wide you have made the docked player (null: its usual width); the height follows the picture's shape
  const [width, setWidth] = useState<number | null>(loadW);
  const sizing = useRef<{ x: number; w: number } | null>(null);
  const maxW = () => Math.max(MIN_W, Math.min(window.innerWidth - 8, 720));
  /** Keeps the player fully on screen, above the tab bar. */
  const clamp = (x: number, y: number): Pos => {
    const el = box.current; const w = el?.offsetWidth ?? 260, h = el?.offsetHeight ?? 160;
    const tabs = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--tabs-h')) || 60;
    return { x: Math.min(Math.max(0, x), Math.max(0, window.innerWidth - w)), y: Math.min(Math.max(0, y), Math.max(0, window.innerHeight - h - tabs)) };
  };

  // follow the page's box while there is one (every frame: it moves when the page scrolls)
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (!anchor) { el.style.cssText = ''; return; }
    let raf = 0;
    const tick = () => {
      const r = anchor.getBoundingClientRect();
      el.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;z-index:25;`;
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [anchor, item?.key]);

  // docked: place it where the reader put it (kept on screen if the window changes size)
  useEffect(() => {
    const el = box.current;
    if (!el || anchor) return;
    const place = () => { el.style.width = width ? `${Math.min(width, maxW())}px` : ''; if (!pos) { el.style.left = el.style.top = el.style.right = el.style.bottom = ''; return; } const c = clamp(pos.x, pos.y); el.style.left = `${c.x}px`; el.style.top = `${c.y}px`; el.style.right = 'auto'; el.style.bottom = 'auto'; };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [pos, width, anchor, item?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const move = (x: number, y: number) => { const c = clamp(x, y); setPos(c); return c; };
  const onGripDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const el = box.current; if (!el) return;
    const r = el.getBoundingClientRect();
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    e.currentTarget.setPointerCapture(e.pointerId);
    gripMoved.current = false;
    gripTaps.current++;
    window.clearTimeout(gripTapTimer.current);
    gripTapTimer.current = window.setTimeout(() => { gripTaps.current = 0; }, 1500);
  };
  const onGripMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.dx, dy = e.clientY - drag.current.dy;
    const el = box.current;
    if (el) { const r = el.getBoundingClientRect(); if (Math.abs(dx - r.left) > 5 || Math.abs(dy - r.top) > 5) gripMoved.current = true; }
    move(dx, dy);
  };
  const onGripUp = () => {
    if (drag.current) {
      const wasMoved = gripMoved.current;
      drag.current = null;
      setPos((p) => { savePosition(p); return p; });
      if (!wasMoved && gripTaps.current >= 2) {
        window.clearTimeout(hintTimer.current);
        setHint('Drag to move, or use arrow keys. Double-tap to reset.');
        hintTimer.current = window.setTimeout(() => setHint(null), 3000);
        gripTaps.current = 0;
      }
    }
  };
  const resizeTo = (w: number) => {
    const el = box.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const nw = Math.min(Math.max(MIN_W, w), maxW());
    // growing from the top-left corner: fix the player there so it grows right and down, then keep it on screen
    const p = clamp(Math.min(r.left, window.innerWidth - nw), r.top);
    setPos(p); setWidth(nw);
    return nw;
  };
  const onSizeDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const el = box.current; if (!el) return;
    sizing.current = { x: e.clientX, w: el.getBoundingClientRect().width };
    e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault();
    sizeMoved.current = false;
    sizeTaps.current++;
    window.clearTimeout(sizeTapTimer.current);
    sizeTapTimer.current = window.setTimeout(() => { sizeTaps.current = 0; }, 1500);
  };
  const onSizeMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!sizing.current) return;
    if (Math.abs(e.clientX - sizing.current.x) > 5) sizeMoved.current = true;
    resizeTo(sizing.current.w + e.clientX - sizing.current.x);
  };
  const onSizeUp = () => {
    if (sizing.current) {
      const wasMoved = sizeMoved.current;
      sizing.current = null;
      saveW(width); savePosition(pos);
      if (!wasMoved && sizeTaps.current >= 2) {
        window.clearTimeout(hintTimer.current);
        setHint('Drag the ⤡ button to resize, or use arrow keys.');
        hintTimer.current = window.setTimeout(() => setHint(null), 3000);
        sizeTaps.current = 0;
      }
    }
  };
  const onSizeKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const el = box.current; if (!el) return;
    const w = el.getBoundingClientRect().width; const step = e.shiftKey ? 80 : 24;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === '+' || e.key === '=') { e.preventDefault(); const n = resizeTo(w + step); saveW(n ?? null); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === '-') { e.preventDefault(); const n = resizeTo(w - step); saveW(n ?? null); }
    else if (e.key === 'Home' || e.key === 'Escape') { e.preventDefault(); setWidth(null); saveW(null); }
  };
  const onGripKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const el = box.current; if (!el) return;
    const r = el.getBoundingClientRect(); const step = e.shiftKey ? 80 : 24;
    const d = e.key === 'ArrowLeft' ? [-step, 0] : e.key === 'ArrowRight' ? [step, 0] : e.key === 'ArrowUp' ? [0, -step] : e.key === 'ArrowDown' ? [0, step] : null;
    if (d) { e.preventDefault(); savePosition(move(r.left + d[0], r.top + d[1])); }
    else if (e.key === 'Home' || e.key === 'Escape') { setPos(null); savePosition(null); }
  };

  // a stream that fails, or no network: say so plainly and offer another try (the frame is loaded again)
  const [bad, setBad] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  useEffect(() => { const f = () => setOnline(navigator.onLine !== false); window.addEventListener('online', f); window.addEventListener('offline', f); return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); }; }, []);
  useEffect(() => { setBad(false); setAttempt(0); }, [item?.key]);
  // while docked, the page keeps room for the player so the last row can scroll above it
  const isDocked = !!item && !anchor;
  useEffect(() => {
    const root = document.documentElement; const el = box.current;
    if (!isDocked || !el) { root.style.removeProperty('--host-h'); return; }
    // room from the player's top edge to the bottom of the screen, so the page's last row can scroll above it wherever it is docked
    const set = () => root.style.setProperty('--host-h', `${Math.max(0, Math.round(window.innerHeight - el.getBoundingClientRect().top)) + 8}px`);
    set(); const ro = new ResizeObserver(set); ro.observe(el); window.addEventListener('resize', set);
    return () => { ro.disconnect(); window.removeEventListener('resize', set); root.style.removeProperty('--host-h'); };
  }, [isDocked, item?.key]);
  const key = item?.key;
  const embed = item?.embed;
  const id = embed && embed.kind === 'iframe' ? ytId(embed.src) : undefined;
  // the address is fixed when this media is first shown: it starts where you left off, and never reloads while it plays
  const src = useMemo(() => {
    if (!embed || embed.kind !== 'iframe') return '';
    if (!id) return embed.src;
    const u = new URL(embed.src);
    const saved = posOf(id);
    if (saved && !u.searchParams.has('start')) u.searchParams.set('start', String(Math.max(0, saved.t - 3)));
    u.searchParams.set('enablejsapi', '1');
    u.searchParams.set('origin', location.origin);
    return u.toString();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const title = item?.title ?? '';
  const titleRef = useRef(title); titleRef.current = title;
  const titleEl = useRef<HTMLAnchorElement>(null);
  const [scrolling, setScrolling] = useState(false);
  // Item 8a: flash brief instructions when controls are tapped without dragging
  const [hint, setHint] = useState<string | null>(null);
  const hintTimer = useRef(0);
  const gripTaps = useRef(0);
  const gripTapTimer = useRef(0);
  const gripMoved = useRef(false);
  const sizeTaps = useRef(0);
  const sizeTapTimer = useRef(0);
  const sizeMoved = useRef(false);
  // true when YouTube's player script could not be loaded: the video still plays, but where the person stopped cannot be remembered, and they are told
  const [noResume, setNoResume] = useState(false);
  // One YouTube player per iframe. The iframe is remounted whenever the media's key changes (the same video opened from another page has another
  // address), so the binding is made again for every key, not only for every video id, and the old player is destroyed, not just forgotten.
  useEffect(() => {
    if (!id || !frame.current) return;
    let live = true, timer = 0;
    setNoResume(false);
    let player: { getCurrentTime(): number; getDuration(): number; destroy(): void } | null = null;
    const save = () => { try { if (player) savePos(id, player.getCurrentTime(), player.getDuration(), titleRef.current); } catch { /* player gone */ } };
    loadYT().then((YT) => {
      if (live && !YT) setNoResume(true);
      if (!live || !YT || !frame.current) return;
      player = new YT.Player(frame.current, { events: { onStateChange: (e) => {
        window.clearInterval(timer);
        if (e.data === 1) timer = window.setInterval(save, 5000);
        else if (e.data === 2 || e.data === 0) save();
      } } });
    });
    return () => { live = false; window.clearInterval(timer); save(); try { player?.destroy(); } catch { /* the iframe is already gone */ } player = null; };
  }, [id, key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Item 8: detect title overflow and toggle the scrolling marquee
  useEffect(() => {
    const el = titleEl.current;
    if (!el) { setScrolling(false); return; }
    const check = () => setScrolling(el.scrollWidth > el.clientWidth);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [title, isDocked]);

  if (!item || !embed) return null;
  const docked = !anchor;
  const offlineFrame = !online && (embed.kind === 'iframe' || bad);
  const msg = bad || offlineFrame ? (!online ? 'You are offline, so this cannot load. Try again when you are back online.' : 'This could not be played. The stream may be down.') : '';
  const mk = `${key}:${attempt}`;
  const onBad = () => setBad(true);
  return (
    <div ref={box} className={`media-host${docked ? ' docked' : ''}${embed.kind === 'audio' ? ' is-audio' : ''}`} role="region" aria-label={docked ? `Now playing: ${title}` : undefined}>
      {docked && (
        <div className="mh-bar">
          <button type="button" className="mh-grip" aria-label="Move the player: drag it, or use the arrow keys. Home puts it back." title="Drag to move" onPointerDown={onGripDown} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripUp} onKeyDown={onGripKey} onDoubleClick={() => { setPos(null); savePosition(null); }}>⠿</button>
          <Link to={item.route} className={`mh-title${scrolling ? ' scrolling' : ''}`} title="Back to where this is on the page" ref={titleEl}><span>{title}</span></Link>
          {embed.kind !== 'audio' && <button type="button" className="mh-size" aria-label="Resize the player: drag, or use the arrow keys (plus and minus also work). Home puts it back." title="Drag to resize" onPointerDown={onSizeDown} onPointerMove={onSizeMove} onPointerUp={onSizeUp} onPointerCancel={onSizeUp} onKeyDown={onSizeKey} onDoubleClick={() => { setWidth(null); saveW(null); }}>⤡</button>}
          <button type="button" className="mh-x" onClick={closeHost} aria-label="Stop and close the player" title="Stop and close the player (pause inside the player keeps it open)">×</button>
        </div>
      )}
      {hint && <div className="mh-hint" role="status">{hint}</div>}
      {embed.kind === 'audio' && <audio key={mk} onError={onBad} onPlaying={() => setBad(false)} controls autoPlay preload="none" src={embed.src} aria-label={title} />}
      {embed.kind === 'video' && <video key={mk} onError={onBad} onPlaying={() => setBad(false)} controls autoPlay preload="none" src={embed.src} aria-label={title} playsInline />}
      {msg && <div className="mh-msg" role="alert"><span>{msg}</span><button type="button" className="btn small" onClick={() => { setBad(false); setAttempt((n) => n + 1); }}>Try again</button></div>}
      {embed.kind === 'iframe' && !offlineFrame && noResume && <p className="mh-note muted small" role="status">Your place in this video cannot be saved right now, so it will start from the beginning next time.</p>}
      {embed.kind === 'iframe' && !offlineFrame && (
        <iframe
          key={mk}
          ref={frame}
          src={src}
          title={`${title} (${embed.provider})`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      )}
    </div>
  );
}
