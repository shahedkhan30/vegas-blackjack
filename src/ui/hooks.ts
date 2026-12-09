import { useEffect, useRef, useState } from 'react';
import type { GameState } from '../engine/types';

/** Window size for card scaling (the layout itself is 100dvh flex). */
export function useViewport(): { w: number; h: number } {
  const read = () => ({ w: Math.min(window.innerWidth, 430), h: Math.min(window.innerHeight, 932) });
  const [vp, setVp] = useState(read);
  useEffect(() => {
    const on = () => setVp(read());
    window.addEventListener('resize', on);
    window.visualViewport?.addEventListener('resize', on);
    return () => {
      window.removeEventListener('resize', on);
      window.visualViewport?.removeEventListener('resize', on);
    };
  }, []);
  return vp;
}

/**
 * The reducer resolves the dealer's turn instantly; this paces the reveal
 * (hole flip, then one card at a time) so the round reads like a real table.
 */
export function useDealerReveal(state: GameState): { shownCount: number; holeShown: boolean; animating: boolean } {
  const roundId = state.round?.id ?? 0;
  const count = state.dealer.length;
  const hole = state.holeRevealed;
  const [shown, setShown] = useState({ roundId, count, hole });

  useEffect(() => {
    if (shown.roundId !== roundId) {
      setShown({ roundId, count: Math.min(count, 2), hole: false });
      return;
    }
    if (count < shown.count || (!hole && shown.hole)) {
      setShown({ roundId, count, hole });
      return;
    }
    if (hole && !shown.hole) {
      const t = setTimeout(() => setShown((s) => ({ ...s, hole: true })), 420);
      return () => clearTimeout(t);
    }
    if (shown.count < count) {
      const t = setTimeout(() => setShown((s) => ({ ...s, count: s.count + 1 })), 480);
      return () => clearTimeout(t);
    }
  }, [roundId, count, hole, shown]);

  if (shown.roundId !== roundId) {
    // First render of a new round: show the fresh deal with the hole card down.
    return { shownCount: Math.min(count, 2), holeShown: false, animating: count > 2 || hole };
  }
  const animating = shown.count < count || (hole && !shown.hole);
  return { shownCount: shown.count, holeShown: shown.hole, animating };
}

/** Casino tempo clock. Resets on every decision (seq), pauses while the coach card is up. */
export function useShotClock(enabled: boolean, seq: number, paused: boolean, seconds: number, onExpire: () => void): number | null {
  const [left, setLeft] = useState(seconds * 1000);
  const expired = useRef(false);
  const cb = useRef(onExpire);
  cb.current = onExpire;

  useEffect(() => {
    setLeft(seconds * 1000);
    expired.current = false;
  }, [seq, seconds, enabled]);

  useEffect(() => {
    if (!enabled || paused) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      setLeft((l) => {
        const n = Math.max(0, l - dt);
        if (n === 0 && !expired.current) {
          expired.current = true;
          queueMicrotask(() => cb.current());
        }
        return n;
      });
    }, 100);
    return () => clearInterval(id);
  }, [enabled, paused, seq]);

  return enabled ? left : null;
}
