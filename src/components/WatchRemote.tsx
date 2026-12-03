import { useEffect, useRef } from 'react';
import { usePlayer } from '../data/PlayerContext';
import { WatchLink } from '../lib/watchLink';
import { nowPlaying, runCommand } from '../lib/watchRemote';

/**
 * Renders nothing. Inside the iOS app with a paired watch, it tells the watch what is playing and carries out the five remote commands.
 * Mounted only on iOS (see App.tsx) and loaded on demand.
 */
export default function WatchRemote() {
  const p = usePlayer();
  const ref = useRef(p);
  ref.current = p;
  const on = useRef(false);

  useEffect(() => {
    let off: (() => Promise<void>) | undefined; let dead = false;
    void (async () => {
      try {
        const { paired, installed } = await WatchLink.isPaired();
        if (!paired || !installed || dead) return;
        on.current = true;
        off = (await WatchLink.addListener('watchCommand', (e) => { runCommand(e.cmd, ref.current); })).remove;
      } catch { /* no native side */ }
    })();
    return () => { dead = true; on.current = false; void off?.(); };
  }, []);

  // publish when what is playing changes, and every half minute while it plays (the watch counts the seconds in between)
  const id = p.current?.id;
  useEffect(() => {
    const send = () => { if (!on.current) return; const n = nowPlaying(ref.current, Date.now()); void WatchLink.publishNowPlaying({ json: n ? JSON.stringify(n) : null }).catch(() => undefined); };
    const first = setTimeout(send, 400);
    const every = p.playing ? setInterval(send, 30000) : undefined;
    return () => { clearTimeout(first); if (every) clearInterval(every); };
  }, [id, p.playing, p.rate]);

  return null;
}
