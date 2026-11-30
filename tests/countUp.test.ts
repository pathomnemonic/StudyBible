import { afterEach, describe, expect, it, vi } from 'vitest';
import { countUp } from '../src/arcade/fx';

// The points on a Basilion round count up from zero. requestAnimationFrame passes the frame's start time, which can be a little
// earlier than the moment countUp read performance.now(); the first frame then showed "+-1 points" (seen in CI on 30 November).
describe('countUp', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('never shows a number below zero or above the target, even when a frame time is earlier than the start', () => {
    const frames: ((t: number) => void)[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => { frames.push(f); return frames.length; });
    vi.spyOn(performance, 'now').mockReturnValue(1000);
    const node = { nodeType: 3, textContent: '35', isConnected: true };
    const el = { firstChild: node } as unknown as HTMLElement;
    countUp(el, 700);
    const shown: number[] = [];
    for (const t of [990, 1000, 1200, 1500, 1800]) { const f = frames.shift(); if (!f) break; f(t); shown.push(Number(node.textContent)); }
    expect(shown.length).toBeGreaterThan(1);
    for (const n of shown) { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(35); }
    expect(node.textContent).toBe('35');
  });
});
