import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { availableMoves, rulesOf, tableView, type TableView } from '../engine/gameReducer';
import { handTotal, totalLabel } from '../engine/hand';
import { fmtShort, fmtUsd } from '../engine/money';
import { MIN_BET_CENTS } from '../engine/rules';
import type { GameState, PlayerHand } from '../engine/types';
import { dealerBustProbability } from '../strategy/evCalculator';
import { indexPlay } from '../strategy/indexPlays';
import { cardOffset, fanWidth, halfDeckLabel, handsLayout } from '../ui/layout';
import { Chip, ChipStack } from './ChipStack';
import { CoachCard } from './CoachCard';
import { PlayingCard } from './PlayingCard';

interface Props {
  state: GameState;
  reveal: { shownCount: number; holeShown: boolean; animating: boolean };
  cardW: number;
  viewportW: number;
  onDismissCoach: () => void;
  onBetTap: () => void;
  bettingEditable: boolean;
  /** Short table message (shuffle, reset). Sits over the felt rule text: clear of the shoe row, the bet circle and the cards. */
  toast?: string | null;
  /** While the bet can change: the chips lie on the felt where your cards go. */
  chips?: ChipRack | null;
}

export interface ChipRack {
  betCents: number;
  maxCents: number;
  size: number;
  onAdd: (cents: number) => void;
}

/** Toast lifetime; matches .toast-life in index.css. */
export const TOAST_MS = 3200;

export function Table({ state, reveal, cardW, viewportW, onDismissCoach, onBetTap, bettingEditable, toast = null, chips = null }: Props) {
  const feltRef = useRef<HTMLDivElement>(null);
  const felt = useSize(feltRef);
  const rules = rulesOf(state);
  const roundId = state.round?.id ?? 0;
  const settled = !!state.round?.complete && !reveal.animating;
  const showTotals = state.settings.showTotals;
  const up = state.dealer[0];
  const coachVisible = !!state.coach;
  const ringUp = !!state.coach?.ringUpcard && !!up;
  // Shoe meter and count show only what the player has seen, never cards the reveal hasn't flipped yet.
  const view = tableView(state, reveal);
  const pro = state.settings.proCountHud;
  const flag = pro ? indexFlag(state, view) : null;

  return (
    <div ref={feltRef} className="felt felt-table relative mx-3 mb-3 mt-2 flex min-h-0 flex-1 flex-col short:mb-2 short:mt-1.5">
      {/* Dealer zone */}
      {/* The shoe and count pills sit well inside the gold pinstripe, clear of the curved corner. */}
      <div className="relative z-10 flex-none px-5 pt-[18px] short:pt-3">
        <div className="flex h-7 items-center justify-between gap-1.5 short:absolute short:inset-x-5 short:top-3.5 short:z-10">
          <div className="flex min-w-0 items-center gap-1.5">{pro && <CountHud view={view} />}</div>
          <ShoeMeter dealt={view.dealtCount} cutAt={state.shoe.cutAt} total={state.shoe.cards.length} live={!!state.round && !settled} />
        </div>
        <div className="mt-4 flex flex-col items-center short:mt-1">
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
          {/* 8px under the cards (not 4): the total pill needs air, and the rest of the felt moves down with it. */}
          <div className="mt-2 flex h-5 items-center gap-1.5 whitespace-nowrap">
            {state.dealer.length > 0 && showTotals && (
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
      <div className="relative flex min-h-[96px] flex-1 flex-col [--print-h:clamp(58px,8.5dvh,70px)] short:min-h-[72px] short:[--print-h:50px]">
        <FeltPrint text={rules.feltArc} />
        <div className="flex min-h-0 flex-1 items-center justify-center">
          {!coachVisible && <MidCenter state={state} settled={settled} bettingEditable={bettingEditable} onBetTap={onBetTap} />}
        </div>
        {state.coach && (
          <div className="absolute inset-x-3 top-1 z-20 flex max-h-[calc(100%-8px)] flex-col items-center">
            <CoachCard coach={state.coach} onDismiss={onDismissCoach} />
          </div>
        )}
        <SharpPill state={state} />
        {toast && (
          <div className={`pointer-events-none absolute inset-x-0 z-30 flex justify-center px-4 ${coachVisible ? 'bottom-1' : 'top-[calc(var(--print-h)+6px)]'}`}>
            <div key={toast} role="status" className="toast-life rounded-full border border-gold/40 bg-black/85 px-3 py-1.5 text-center text-[12px] text-gold-soft shadow-lg">
              {toast}
            </div>
          </div>
        )}
      </div>

      {/* Player zone: your cards, or while you bet, the chips (same height, so nothing above shifts). */}
      <div className="flex-none px-3 pb-5 short:pb-2" style={chips ? undefined : splitLift(state.hands.length)}>
        <PlayerHands state={state} cardW={cardW} viewportW={viewportW} settled={settled} showTotals={showTotals} empty={!!chips} />
      </div>
      {chips && felt && <ChipArc rack={chips} feltW={felt.w} feltH={felt.h} />}
    </div>
  );
}

/** The felt's size, for laying the chips along its curved edge. */
function useSize(ref: React.RefObject<HTMLElement | null>): { w: number; h: number } | null {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize((s) => (s && s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

const RACK = [5000, 10000, 25000, 50000];
/** Where each chip sits along the arc: -1 is the left end, 1 the right. */
const RACK_AT = [-0.75, -0.25, 0.25, 0.75];

/**
 * Betting: the chips lie along the felt's curved bottom edge, where your cards go, each turned to follow
 * the curve. The felt's bottom is a half-ellipse (border-radius 50% / 16%), so the chips ride a smaller
 * ellipse inside it, clear of the rail and the gold pinstripe. Tap a chip to add it to the bet.
 */
function ChipArc({ rack, feltW, feltH }: { rack: ChipRack; feltW: number; feltH: number }) {
  const { size, betCents, maxCents, onAdd } = rack;
  const inset = size / 2 + 20;
  const rx = feltW / 2 - inset;
  const ry = Math.max(6, feltH * 0.16 - inset);
  return (
    <div className="pointer-events-none absolute inset-0 z-10" role="group" aria-label="Chips">
      {RACK.map((c, i) => {
        const u = RACK_AT[i];
        const k = Math.sqrt(1 - u * u);
        const x = feltW / 2 + u * rx;
        const y = inset + ry * (1 - k);
        const deg = (Math.atan((-(ry / rx) * u) / k) * 180) / Math.PI;
        return (
          <button
            key={c}
            onClick={() => onAdd(c)}
            disabled={betCents + c > maxCents}
            aria-label={`Add ${fmtUsd(c)}`}
            className="press-icon pointer-events-auto absolute rounded-full disabled:opacity-30"
            style={{ left: x - size / 2, bottom: y - size / 2, width: size, height: size }}
          >
            <span className="pop-in block" style={{ animationDelay: `${i * 30}ms` }}>
              <span className="block drop-shadow-[0_3px_3px_rgba(0,0,0,0.35)]" style={{ transform: `rotate(${deg.toFixed(1)}deg)` }}>
                <Chip cents={c} size={size} />
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The count play for the current spot, from the same rule the coach grades with. */
function indexFlag(state: GameState, view: TableView): string | null {
  if (state.phase === 'insurance') return view.trueCount >= 3 ? 'Count +3: take insurance' : null;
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

function Pill({ children, tone = 'dark', compact = false }: { children: React.ReactNode; tone?: 'dark' | 'light' | 'gold'; compact?: boolean }) {
  return (
    <span
      className={`whitespace-nowrap rounded-full font-bold tabular ${compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-[12px]'} ${tone === 'gold' ? 'bg-gold-soft text-ink' : tone === 'light' ? 'bg-white text-ink shadow-sm' : 'bg-black/35 text-white/90'}`}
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
  const fill = total > 0 ? left / total : 0;
  const cut = total > 0 && cutAt > 0 ? (total - cutAt) / total : 0;
  const status = cutOut ? (live ? 'Last hand' : 'Shuffle') : `${halfDeckLabel(left)} decks`;
  return (
    <div
      className="flex h-7 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-white/95 pl-2.5 pr-3 text-[11.5px] font-bold text-ink shadow-sm"
      aria-label={`Shoe: ${left} cards left${cutOut ? ', cut card is out' : ''}`}
    >
      {/* What's left in the shoe, with the cut card's spot in red. */}
      <div className="relative h-2 w-7 overflow-hidden rounded-full bg-ink/10" aria-hidden>
        <div className="h-full origin-left rounded-full bg-felt transition-transform duration-300 ease-(--ease-out)" style={{ transform: `scaleX(${fill})` }} />
        <div className="absolute inset-y-0 w-[2px] bg-casino-red" style={{ left: `calc(${cut * 100}% - 1px)` }} />
      </div>
      <span className={cutOut ? 'text-casino-red' : 'tabular'}>
        {!cutOut && <span className="font-semibold text-ink/45 short:hidden">Shoe </span>}
        {status}
      </span>
    </div>
  );
}

function CountHud({ view }: { view: TableView }) {
  const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  return (
    <div className="flex h-7 min-w-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-black/40 px-2 text-[10px] font-bold tabular text-sky-200">
      <span>Count {sign(view.runningCount)}</span>
      <span className="text-sky-200/70">Per deck {sign(Math.round(view.trueCount * 10) / 10)}</span>
    </div>
  );
}

/**
 * The felt's printed rules, the way a Vegas table prints them: gold lines on gentle concentric arcs
 * around the player side, the insurance line between two rails. The rails rise into the empty
 * corners beside the dealer's cards, so the SVG is anchored to the bottom of its slot and overflows up.
 */
const ARC_CY = -380;
function arcPath(r: number, halfSpan: number): string {
  const y = ARC_CY + Math.sqrt(r * r - halfSpan * halfSpan);
  return `M ${200 - halfSpan} ${y.toFixed(2)} A ${r} ${r} 0 0 0 ${200 + halfSpan} ${y.toFixed(2)}`;
}

function FeltPrint({ text }: { text: string }) {
  const [headline, dealerRule = '', insurance = ''] = text.split('  •  ');
  const id = useId().replace(/:/g, '');
  const gold = '#E8C15A';
  const lines: { r: number; size: number; weight: number; spacing: number; opacity: number; text: string }[] = [
    { r: 450, size: 16, weight: 800, spacing: 1.2, opacity: 1, text: headline },
    { r: 465, size: 8.5, weight: 600, spacing: 1.6, opacity: 0.85, text: dealerRule },
    { r: 487, size: 9.5, weight: 700, spacing: 1.5, opacity: 0.95, text: insurance },
  ];
  return (
    <div className="pointer-events-none relative h-(--print-h) shrink-0" aria-hidden>
      <svg
        viewBox="0 0 400 120"
        preserveAspectRatio="xMidYMax meet"
        overflow="visible"
        textRendering="geometricPrecision"
        className="absolute inset-x-0 bottom-0 w-full short:inset-x-[6%] short:w-[88%]"
        style={{ aspectRatio: '400 / 120' }}
      >
        <defs>
          {lines.map((l, i) => (
            <path key={i} id={`${id}-a${i}`} d={arcPath(l.r, 196)} />
          ))}
        </defs>
        <path d={arcPath(474, 200)} fill="none" stroke={gold} strokeOpacity="0.8" strokeWidth="1.3" />
        <path d={arcPath(497, 200)} fill="none" stroke={gold} strokeOpacity="0.8" strokeWidth="1.3" />
        {lines.map((l, i) => (
          <text key={i} fill={gold} fillOpacity={l.opacity} fontSize={l.size} fontWeight={l.weight} letterSpacing={l.spacing}>
            <textPath href={`#${id}-a${i}`} startOffset="50%" textAnchor="middle">
              {l.text}
            </textPath>
          </text>
        ))}
      </svg>
    </div>
  );
}

function MidCenter({ state, settled, bettingEditable, onBetTap }: { state: GameState; settled: boolean; bettingEditable: boolean; onBetTap: () => void }) {
  const round = state.round;
  if (round?.complete && settled && !bettingEditable) {
    const net = round.netCents;
    const word = net > 0 ? 'Win' : net < 0 ? 'Loss' : 'Bet back';
    const color = net > 0 ? 'text-emerald-300' : net < 0 ? 'text-rose-300' : 'text-white/80';
    const ins = round.insurance;
    return (
      <div className="pop-in flex flex-col items-center">
        <div className={`font-serif text-[26px] font-bold leading-none tabular ${color}`}>{net === 0 ? 'PUSH' : fmtUsd(net, { sign: true })}</div>
        <div className="mt-1 text-[10px] font-bold uppercase tracking-[0.22em] text-white/45">
          {word}
          {ins.takenCents > 0 ? ` · insurance ${fmtUsd(ins.netCents, { sign: true })}` : ''}
          {ins.evenMoney ? ' · even money' : ''}
        </div>
      </div>
    );
  }
  const live = round && (!round.complete || !settled);
  // During a round (and the dealer's turn) the circle holds everything at risk, so a double or split shows in it.
  const amount = live ? state.hands.reduce((a, h) => a + h.betCents, 0) || round.initialBetCents : state.betCents;
  // Chips come off the felt $50 at a time only at a full stack: a short stack's bet is always ALL-IN.
  const editable = state.phase === 'betting' && bettingEditable && state.cashCents >= MIN_BET_CENTS && state.betCents > 0;
  return (
    <button
      onClick={editable ? onBetTap : undefined}
      disabled={!editable}
      aria-label={editable ? 'Lower bet' : 'Bet'}
      className="press-icon flex h-[clamp(54px,8.5dvh,78px)] w-[clamp(54px,8.5dvh,78px)] short:h-12 short:w-12 items-center justify-center rounded-full border-2 border-gold-soft/80 bg-black/5"
    >
      {amount > 0 ? <ChipStack cents={amount} size={26} /> : <span className="text-[12px] font-bold text-gold-soft/70">Bet</span>}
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
    <div className="pointer-events-none absolute inset-x-0 bottom-1 z-30 flex justify-center">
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
      return { text: `Blackjack ${fmtUsd(n, { sign: true })}`, cls: 'bg-gold-soft text-black' };
    case 'evenMoney':
      return { text: `Even money ${fmtUsd(n, { sign: true })}`, cls: 'bg-gold-soft text-black' };
    case 'win':
      return { text: fmtUsd(n, { sign: true }), cls: 'bg-emerald-500 text-black' };
    case 'push':
      return { text: 'Push', cls: 'bg-white text-black' };
    case 'bust':
      return { text: `Bust ${fmtUsd(n)}`, cls: 'bg-casino-red text-white' };
    case 'surrender':
      return { text: `Surrender ${fmtUsd(n)}`, cls: 'bg-zinc-600 text-white' };
    case 'lose':
      return { text: fmtUsd(n), cls: 'bg-casino-red text-white' };
  }
}

/**
 * Split boxes sit near the felt's curved bottom corners. The curve is 16% of the felt's height, so lift the
 * row by a share of it (more for 3–4 boxes, whose outer boxes sit closer to the corners).
 */
function splitLift(hands: number): React.CSSProperties | undefined {
  if (hands < 2) return undefined;
  const k = hands === 2 ? 0.05 : hands === 3 ? 0.07 : 0.09;
  return { paddingBottom: `max(20px, calc((100dvh - 250px) * ${k} + 10px))` };
}

/**
 * Height a hand adds under its cards: 6 top pad + 8 gap + 20 total row + 2 gap + 20 badge row + 4 bottom pad.
 * The empty spot (betting, chips on the felt) uses the same height, so the bet circle never moves on the deal.
 */
const HAND_EXTRA = 60;

function PlayerHands({ state, cardW, viewportW, settled, showTotals, empty }: { state: GameState; cardW: number; viewportW: number; settled: boolean; showTotals: boolean; empty: boolean }) {
  const hands = state.hands;
  const roundId = state.round?.id ?? 0;
  const multi = hands.length > 1;
  const live = !!state.round && !state.round.complete;
  const layout = handsLayout(viewportW, hands.length, cardW);
  const w = layout.cardW;
  const h = layout.cardH;
  const lastBetHidden = !live && !settled;

  if (empty) return <div style={{ height: h + HAND_EXTRA }} aria-hidden />;
  if (hands.length === 0) {
    return <div style={{ height: h + HAND_EXTRA }} className="flex items-center justify-center text-[11px] uppercase tracking-[0.25em] text-white/25">Place your bet</div>;
  }
  return (
    <div className="flex items-end justify-center gap-1" style={{ minHeight: h + HAND_EXTRA }}>
      {hands.map((hand, hi) => {
        const n = hand.cards.length;
        const offset = cardOffset(layout, n, multi);
        const width = fanWidth(layout, n, multi);
        const active = live && state.phase === 'playing' && hi === state.activeHand && multi;
        const badge = settled ? resultBadge(hand) : null;
        const showBadge = !!badge && !lastBetHidden;
        const dim = settled && (hand.outcome === 'bust' || hand.outcome === 'lose' || hand.outcome === 'surrender');
        const total = showTotals && (
          <Pill tone={active ? 'gold' : 'light'} compact={multi}>
            {handTotal(hand.cards).total > 21 ? handTotal(hand.cards).total : totalLabel(hand.cards, hand.done || settled)}
          </Pill>
        );
        const badgeEl = showBadge && <span className={`pop-in inline-block whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-extrabold tabular ${badge.cls}`}>{badge.text}</span>;
        return (
          <div key={`${roundId}-h-${hi}`} className="flex flex-col items-center" style={{ width: multi ? layout.slotW : undefined }}>
          <div className={`flex flex-col items-center rounded-xl px-1.5 pb-1 pt-1.5 transition-shadow ${active ? 'active-hand-ring bg-gold/5' : ''}`}>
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
                <div className="mt-2 flex h-5 items-center">{total}</div>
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
                <div className="mt-2 flex h-5 items-center gap-1 whitespace-nowrap">
                  {total}
                  {hand.doubled && <span className="text-[10px] font-bold text-gold-soft">2×</span>}
                </div>
                <div className="mt-0.5 h-5">{badgeEl}</div>
              </>
            )}
          </div>
          </div>
        );
      })}
    </div>
  );
}
