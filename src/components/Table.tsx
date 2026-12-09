import { useEffect, useState } from 'react';
import { availableMoves, rulesOf, tableView, type TableView } from '../engine/gameReducer';
import { totalLabel } from '../engine/hand';
import { fmtShort, fmtUsd } from '../engine/money';
import { MIN_BET_CENTS } from '../engine/rules';
import type { GameState, PlayerHand } from '../engine/types';
import { dealerBustProbability } from '../strategy/evCalculator';
import { indexPlay } from '../strategy/indexPlays';
import { cardOffset, fanWidth, halfDeckLabel, handsLayout } from '../ui/layout';
import { ChipStack } from './ChipStack';
import { CoachCard } from './CoachCard';
import { PlayingCard } from './PlayingCard';

interface Props {
  state: GameState;
  reveal: { shownCount: number; holeShown: boolean; animating: boolean };
  cardW: number;
  viewportW: number;
  onDismissCoach: () => void;
  onBetTap: () => void;
  onOpenDrill: () => void;
  bettingEditable: boolean;
  /** Short table message (shuffle, reset). Sits over the felt rule text: clear of the shoe row, the bet circle and the cards. */
  toast?: string | null;
}

/** Toast lifetime; matches .toast-life in index.css. */
export const TOAST_MS = 3200;

export function Table({ state, reveal, cardW, viewportW, onDismissCoach, onBetTap, onOpenDrill, bettingEditable, toast = null }: Props) {
  const rules = rulesOf(state);
  const roundId = state.round?.id ?? 0;
  const settled = !!state.round?.complete && !reveal.animating;
  const hideTotals = state.settings.hideTotals;
  const up = state.dealer[0];
  const coachVisible = !!state.coach;
  const ringUp = !!state.coach?.ringUpcard && !!up;
  // Shoe meter and count show only what the player has seen, never cards the reveal hasn't flipped yet.
  const view = tableView(state, reveal);
  const pro = state.settings.proCountHud;
  const flag = pro ? indexFlag(state, view) : null;

  return (
    <div className="felt relative flex min-h-0 flex-1 flex-col">
      {/* Dealer zone */}
      <div className="relative flex-none px-3 pt-1.5">
        <div className="flex h-7 items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              onClick={onOpenDrill}
              disabled={reveal.animating}
              aria-label="Tough Hands Drill"
              className="press relative flex h-7 min-w-[48px] shrink-0 items-center justify-center rounded-full border border-gold/50 bg-black/30 px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-gold-soft before:absolute before:-inset-x-1 before:-inset-y-[9px] before:content-[''] active:bg-gold/20 disabled:opacity-40"
            >
              Drill
            </button>
            {pro && <CountHud view={view} />}
          </div>
          <ShoeMeter dealt={view.dealtCount} cutAt={state.shoe.cutAt} total={state.shoe.cards.length} live={!!state.round && !settled} />
        </div>
        <div className="mt-1 flex flex-col items-center">
          <div className="flex items-end justify-center" style={{ minHeight: Math.round(cardW * 1.4) }}>
            {state.dealer.slice(0, Math.max(2, reveal.shownCount)).map((card, i) => {
              const isHole = i === 1;
              const faceDown = isHole && !reveal.holeShown;
              const peek = isHole && faceDown && !!state.round?.dealerPeeked && !state.round.dealerBlackjack && (up?.rank === 1 || (up?.rank ?? 0) >= 10);
              return (
                <div key={`${roundId}-d-${i}`} style={{ marginLeft: i === 0 ? 0 : -Math.round(cardW * 0.42), zIndex: i }}>
                  <PlayingCard card={card} width={cardW} faceDown={faceDown} delayMs={i < 2 ? 120 + i * 240 : 0} ring={i === 0 && ringUp} wiggle={peek} />
                </div>
              );
            })}
            {state.dealer.length === 0 && <div className="text-[11px] uppercase tracking-[0.25em] text-white/25">Dealer</div>}
          </div>
          <div className="mt-1 flex h-5 items-center gap-1.5 whitespace-nowrap">
            {state.dealer.length > 0 && !hideTotals && (
              <Pill>{reveal.holeShown ? totalLabel(state.dealer.slice(0, reveal.shownCount), settled) : totalLabel([state.dealer[0]])}</Pill>
            )}
            {state.settings.trainingMode === 'guided' && up && !reveal.holeShown && (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                ~{Math.round(dealerBustProbability(up, rules.hitSoft17) * 100)}% Bust
              </span>
            )}
            {flag && <span className="rounded-full border border-amber-300/40 bg-black/50 px-2 py-0.5 text-[10px] font-bold text-amber-300">{flag}</span>}
          </div>
        </div>
      </div>

      {/* Mid felt: rule arc, bet circle, coach card */}
      <div className="relative flex min-h-[96px] flex-1 flex-col">
        <FeltArc text={rules.feltArc} />
        <div className="flex min-h-0 flex-1 items-center justify-center">
          {!coachVisible && <MidCenter state={state} settled={settled} bettingEditable={bettingEditable} onBetTap={onBetTap} />}
        </div>
        {state.coach && (
          <div className="absolute inset-x-2 top-1 z-20 flex max-h-[calc(100%-8px)] flex-col">
            <CoachCard coach={state.coach} onDismiss={onDismissCoach} />
          </div>
        )}
        <SharpPill state={state} />
        {toast && (
          <div className="pointer-events-none absolute inset-x-0 top-1 z-30 flex justify-center px-4">
            <div key={toast} role="status" className="toast-life rounded-full border border-gold/40 bg-black/85 px-3 py-1.5 text-center text-[12px] text-gold-soft shadow-lg">
              {toast}
            </div>
          </div>
        )}
      </div>

      {/* Player zone */}
      <div className="flex-none px-2 pb-2">
        <PlayerHands state={state} cardW={cardW} viewportW={viewportW} settled={settled} hideTotals={hideTotals} />
      </div>
    </div>
  );
}

/** The I18 deviation for the current spot, from the same rule the coach grades with. */
function indexFlag(state: GameState, view: TableView): string | null {
  if (state.phase === 'insurance') return view.trueCount >= 3 ? 'I18: Insure at TC ≥ +3' : null;
  if (state.phase !== 'playing') return null;
  const hand = state.hands[state.activeHand];
  const up = state.dealer[0];
  if (!hand || hand.done || !up) return null;
  const avail = availableMoves(state);
  const play = indexPlay(
    { cards: hand.cards, up, rules: rulesOf(state), canDouble: avail.double.ok, canSplit: avail.split.ok, canSurrender: avail.surrender.ok },
    view.trueCount,
  );
  return play?.label ?? null;
}

function Pill({ children, tone = 'dark', compact = false }: { children: React.ReactNode; tone?: 'dark' | 'gold'; compact?: boolean }) {
  return (
    <span
      className={`whitespace-nowrap rounded-full font-bold tabular ${compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-[12px]'} ${tone === 'gold' ? 'bg-gold text-black' : 'bg-black/45 text-white/90'}`}
    >
      {children}
    </span>
  );
}

/**
 * The shoe as a Vegas dealer runs it: cards left drain toward the red cut card, which sits about
 * 1.5 decks from the back. When it comes out the round is finished ("Last hand"), then the dealer
 * shuffles before the next deal and burns one card.
 */
function ShoeMeter({ dealt, cutAt, total, live }: { dealt: number; cutAt: number; total: number; live: boolean }) {
  const left = Math.max(0, total - dealt);
  const cutOut = cutAt > 0 && dealt >= cutAt;
  const fill = total > 0 ? (left / total) * 100 : 0;
  const cut = total > 0 && cutAt > 0 ? ((total - cutAt) / total) * 100 : 0;
  const status = cutOut ? (live ? 'Last hand' : 'Shuffle') : `${halfDeckLabel(left)} decks`;
  return (
    <div className="flex shrink-0 items-center gap-1.5" aria-label={`Shoe: ${left} cards left${cutOut ? ', cut card is out' : ''}`}>
      <div className="text-right text-[9px] font-semibold uppercase leading-tight tracking-wider text-white/40">
        Shoe
        <br />
        <span className={`whitespace-nowrap normal-case tracking-normal text-[10px] ${cutOut ? 'font-bold text-rose-300' : 'tabular text-white/60'}`}>{status}</span>
      </div>
      <div className="relative h-7 w-[46px] overflow-hidden rounded-[5px] border border-gold/40 bg-black/40 p-[3px]">
        <div className="h-full origin-left rounded-[3px] bg-gradient-to-r from-gold/70 to-gold-soft transition-transform duration-300 ease-(--ease-out)" style={{ transform: `scaleX(${fill / 100})` }} />
        <div className="absolute inset-y-0 w-[2px] bg-rose-500" style={{ left: `calc(3px + (100% - 6px) * ${cut / 100})` }} title="cut card" />
      </div>
    </div>
  );
}

function CountHud({ view }: { view: TableView }) {
  const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  return (
    <div className="flex h-7 min-w-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-black/40 px-2 text-[10px] font-bold tabular text-sky-200">
      <span>RC {sign(view.runningCount)}</span>
      <span>TC {sign(Math.round(view.trueCount * 10) / 10)}</span>
    </div>
  );
}

function FeltArc({ text }: { text: string }) {
  const [headline, ...rest] = text.split('  •  ');
  return (
    <svg viewBox="0 0 400 74" preserveAspectRatio="xMidYMin meet" className="pointer-events-none h-[clamp(36px,7.5dvh,60px)] w-full shrink-0 opacity-85" aria-hidden>
      <defs>
        <path id="felt-arc-1" d="M 40 8 Q 200 62 360 8" />
        <path id="felt-arc-2" d="M 14 22 Q 200 86 386 22" />
      </defs>
      <path d="M 6 2 Q 200 66 394 2" fill="none" stroke="#C9A44C" strokeOpacity="0.35" strokeWidth="1" />
      <text fontSize="13" letterSpacing="2.2" fill="#C9A44C" fontWeight="700" fontFamily="Georgia, serif">
        <textPath href="#felt-arc-1" startOffset="50%" textAnchor="middle">
          {headline}
        </textPath>
      </text>
      <text fontSize="8.6" letterSpacing="1.3" fill="#C9A44C" fillOpacity="0.8" fontWeight="600" fontFamily="Georgia, serif">
        <textPath href="#felt-arc-2" startOffset="50%" textAnchor="middle">
          {rest.join('  •  ')}
        </textPath>
      </text>
    </svg>
  );
}

function MidCenter({ state, settled, bettingEditable, onBetTap }: { state: GameState; settled: boolean; bettingEditable: boolean; onBetTap: () => void }) {
  const round = state.round;
  if (round?.complete && settled && !bettingEditable) {
    const net = round.netCents;
    const word = net > 0 ? 'WIN' : net < 0 ? 'LOSS' : 'PUSH';
    const color = net > 0 ? 'text-emerald-300' : net < 0 ? 'text-rose-300' : 'text-white/80';
    const ins = round.insurance;
    return (
      <div className="pop-in flex flex-col items-center">
        <div className={`font-serif text-[26px] font-bold leading-none tabular ${color}`}>{net === 0 ? 'PUSH' : fmtUsd(net, { sign: true })}</div>
        <div className="mt-1 text-[10px] font-bold uppercase tracking-[0.22em] text-white/45">
          {net === 0 ? 'Round' : word}
          {ins.takenCents > 0 ? ` · insurance ${fmtUsd(ins.netCents, { sign: true })}` : ''}
          {ins.evenMoney ? ' · even money' : ''}
        </div>
      </div>
    );
  }
  const live = round && !round.complete;
  const amount = live ? round.initialBetCents : state.betCents;
  // Chips come off the felt $50 at a time only at a full stack: a short stack's bet is always ALL-IN.
  const editable = state.phase === 'betting' && bettingEditable && state.cashCents >= MIN_BET_CENTS;
  return (
    <button
      onClick={editable ? onBetTap : undefined}
      disabled={!editable}
      aria-label={editable ? 'Remove $50 from bet' : 'Bet'}
      className="flex h-[clamp(58px,10.5dvh,78px)] w-[clamp(58px,10.5dvh,78px)] items-center justify-center rounded-full border-2 border-dashed border-gold/45 bg-black/10"
    >
      {amount > 0 ? <ChipStack cents={amount} size={26} /> : <span className="text-[10px] font-bold uppercase tracking-widest text-gold/50">Bet</span>}
    </button>
  );
}

function SharpPill({ state }: { state: GameState }) {
  const [visibleId, setVisibleId] = useState<number | null>(null);
  useEffect(() => {
    if (!state.sharp) return;
    setVisibleId(state.sharp.id);
    const t = setTimeout(() => setVisibleId(null), 1200);
    return () => clearTimeout(t);
  }, [state.sharp?.id]);
  // Never stack on a coach card: the coach owns the top of the felt.
  if (!state.sharp || visibleId !== state.sharp.id || state.coach) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-1 z-30 flex justify-center">
      <div className="pop-in rounded-full border border-emerald-300/50 bg-emerald-700/90 px-3 py-1 text-[12px] font-bold text-emerald-50 shadow-lg">
        {state.sharp.text}
      </div>
    </div>
  );
}

function resultBadge(h: PlayerHand): { text: string; cls: string } | null {
  if (!h.outcome || h.netCents === null) return null;
  const n = h.netCents;
  switch (h.outcome) {
    case 'blackjack':
      return { text: `BJ ${fmtUsd(n, { sign: true })}`, cls: 'bg-gold text-black' };
    case 'evenMoney':
      return { text: `EVEN ${fmtUsd(n, { sign: true })}`, cls: 'bg-gold/80 text-black' };
    case 'win':
      return { text: fmtUsd(n, { sign: true }), cls: 'bg-emerald-500 text-black' };
    case 'push':
      return { text: 'PUSH', cls: 'bg-white/80 text-black' };
    case 'bust':
      return { text: 'BUST', cls: 'bg-rose-600 text-white' };
    case 'surrender':
      return { text: `SURR ${fmtUsd(n)}`, cls: 'bg-zinc-500 text-white' };
    case 'lose':
      return { text: fmtUsd(n), cls: 'bg-rose-700 text-white' };
  }
}

function PlayerHands({ state, cardW, viewportW, settled, hideTotals }: { state: GameState; cardW: number; viewportW: number; settled: boolean; hideTotals: boolean }) {
  const hands = state.hands;
  const roundId = state.round?.id ?? 0;
  const multi = hands.length > 1;
  const live = !!state.round && !state.round.complete;
  const layout = handsLayout(viewportW, hands.length, cardW);
  const w = layout.cardW;
  const h = layout.cardH;
  const lastBetHidden = !live && !settled;

  if (hands.length === 0) {
    return <div style={{ height: h + 46 }} className="flex items-center justify-center text-[11px] uppercase tracking-[0.25em] text-white/25">Place your bet</div>;
  }
  return (
    <div className="flex items-end justify-center gap-1" style={{ minHeight: h + 46 }}>
      {hands.map((hand, hi) => {
        const n = hand.cards.length;
        const offset = cardOffset(layout, n, multi);
        const width = fanWidth(layout, n, multi);
        const active = live && state.phase === 'playing' && hi === state.activeHand && multi;
        const badge = settled ? resultBadge(hand) : null;
        const showBadge = !!badge && !lastBetHidden;
        const dim = settled && (hand.outcome === 'bust' || hand.outcome === 'lose' || hand.outcome === 'surrender');
        const total = !hideTotals && (
          <Pill tone={active ? 'gold' : 'dark'} compact={multi}>
            {totalLabel(hand.cards, hand.done || settled)}
          </Pill>
        );
        const badgeEl = showBadge && <span className={`pop-in inline-block whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-extrabold tabular ${badge.cls}`}>{badge.text}</span>;
        return (
          <div
            key={`${roundId}-h-${hi}`}
            className={`flex flex-col items-center rounded-xl px-1 pb-1 pt-1.5 transition-shadow ${active ? 'active-hand-ring bg-gold/5' : ''}`}
            style={{ width: multi ? layout.slotW : undefined }}
          >
            <div className="relative" style={{ width, height: h }}>
              {hand.cards.map((card, ci) => (
                <div key={`${roundId}-${hi}-${ci}`} className="absolute top-0" style={{ left: ci * offset, zIndex: ci }}>
                  <PlayingCard card={card} width={w} delayMs={!multi && ci < 2 ? ci * 240 : 0} dim={dim} />
                </div>
              ))}
            </div>
            {multi ? (
              // Split boxes are narrow: total on its own line, then the wager, which the result badge replaces at settlement.
              <>
                <div className="mt-1 flex h-5 items-center">{total}</div>
                <div className="mt-0.5 flex h-5 items-center whitespace-nowrap">
                  {badgeEl || (
                    <span className="text-[10.5px] font-bold text-gold-soft tabular">
                      {layout.slotW < 100 ? fmtShort(hand.betCents) : fmtUsd(hand.betCents)}
                      {hand.doubled ? ' · 2×' : ''}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="mt-1 flex h-5 items-center gap-1 whitespace-nowrap">
                  {total}
                  {hand.doubled && <span className="text-[10px] font-bold text-gold-soft">2×</span>}
                </div>
                <div className="mt-0.5 h-5">{badgeEl}</div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
