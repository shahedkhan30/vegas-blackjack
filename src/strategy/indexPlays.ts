import { cardValue, handTotal } from '../engine/hand';
import type { PlayerMove } from '../engine/types';
import { recommendedMove, type StrategyContext } from './basicStrategy';

/**
 * The three Illustrious 18 play deviations the Pro Count HUD shows (insurance at TC >= +3 lives in
 * feedbackEngine). Each one only turns a basic-strategy HIT into a STAND, so it never overrides a
 * surrender, split or double: 16 v 10 with surrender available still surrenders.
 */
export interface IndexPlay {
  move: PlayerMove;
  /** HUD label, e.g. "Count 0+: stand 16 vs 10". */
  label: string;
  minTrueCount: number;
}

const PLAYS: readonly { total: number; up: number; minTc: number; label: string }[] = [
  { total: 16, up: 10, minTc: 0, label: 'Count 0+: stand 16 vs 10' },
  { total: 15, up: 10, minTc: 4, label: 'Count +4: stand 15 vs 10' },
  { total: 12, up: 3, minTc: 2, label: 'Count +2: stand 12 vs 3' },
];

export function indexPlay(ctx: StrategyContext, trueCount: number): IndexPlay | null {
  const t = handTotal(ctx.cards);
  if (t.soft) return null;
  const upV = cardValue(ctx.up.rank);
  const play = PLAYS.find((p) => p.total === t.total && p.up === upV);
  if (!play || trueCount < play.minTc) return null;
  if (recommendedMove(ctx) !== 'hit') return null;
  return { move: 'stand', label: play.label, minTrueCount: play.minTc };
}
