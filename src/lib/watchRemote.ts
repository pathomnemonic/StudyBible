/**
 * The Now Playing remote on the watch. The phone publishes what is playing (title, place, speed) and the watch sends back one of five commands.
 * Pure mapping only, so it is tested on its own; the component that wires it to the player and the plugin is src/components/WatchRemote.tsx.
 * Only what is playing leaves the app, and only to the paired watch.
 */
export interface NowPlaying { v: 1; title: string; album: string; playing: boolean; position: number; duration: number; rate: number; at: number; fwd: number; back: number }
export type RemoteCommand = 'toggle' | 'back' | 'forward' | 'faster' | 'slower';
export const REMOTE_COMMANDS: readonly RemoteCommand[] = ['toggle', 'back', 'forward', 'faster', 'slower'];
export const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export interface PlayerLike {
  current: { title: string; artist?: string; album?: string } | null;
  playing: boolean; position: number; duration: number; rate: number; fwd: number; back: number;
  toggle(): void; skip(d: number): void; setRate(r: number): void;
}

/** What to show on the watch, or null when nothing is loaded. `nowMs` stamps the position so the watch can count on from it while playing. */
export function nowPlaying(p: PlayerLike, nowMs: number): NowPlaying | null {
  if (!p.current) return null;
  const n = (x: number) => (Number.isFinite(x) && x > 0 ? Math.round(x) : 0);
  return { v: 1, title: p.current.title.slice(0, 80), album: (p.current.album ?? p.current.artist ?? '').slice(0, 60), playing: p.playing, position: n(p.position), duration: n(p.duration), rate: p.rate || 1, at: Math.floor(nowMs / 1000), fwd: n(p.fwd) || 30, back: n(p.back) || 15 };
}

/** The next speed up or down the list, staying at the end of it. */
export function stepRate(rate: number, dir: 1 | -1): number {
  let i = RATES.findIndex((r) => r >= rate - 1e-6);
  if (i < 0) i = RATES.length - 1;
  return RATES[Math.min(RATES.length - 1, Math.max(0, i + dir))];
}

/** Carry out a command from the watch. Anything that is not one of the five is ignored. Returns whether it did something. */
export function runCommand(cmd: unknown, p: PlayerLike): boolean {
  if (!p.current || typeof cmd !== 'string' || !REMOTE_COMMANDS.includes(cmd as RemoteCommand)) return false;
  switch (cmd as RemoteCommand) {
    case 'toggle': p.toggle(); break;
    case 'back': p.skip(-(p.back || 15)); break;
    case 'forward': p.skip(p.fwd || 30); break;
    case 'faster': p.setRate(stepRate(p.rate, 1)); break;
    case 'slower': p.setRate(stepRate(p.rate, -1)); break;
  }
  return true;
}
