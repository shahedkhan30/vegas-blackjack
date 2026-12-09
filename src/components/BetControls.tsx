import { BET_STEP_CENTS, isShortStack, isValidBet, MAX_BET_CENTS, maxPresetLabel, MIN_BET_CENTS, reserveNote, STARTING_BANKROLL_CENTS } from '../engine/rules';
import { fmtUsd } from '../engine/money';
import type { GameState } from '../engine/types';
import { Chip } from './ChipStack';
import { IconMinus, IconPlus } from './Icons';

interface Props {
  state: GameState;
  onSetBet: (cents: number) => void;
  onDeal: () => void;
  /** At $0 the bankroll resets right here: no trip to Settings. */
  onReset: () => void;
}

const btn = 'press min-h-[46px] rounded-full font-bold disabled:opacity-35 short:min-h-[40px]';
/** The felt-green casino button with a gold pinstripe: DEAL, REBET, ALL-IN. */
const primary = `${btn} wide flex w-full flex-col items-center justify-center bg-felt font-black text-white shadow-[inset_0_0_0_1.5px_rgba(232,193,90,0.55),0_6px_16px_rgba(15,102,64,0.3)] short:min-h-[52px]`;
const quiet = 'bg-white text-ink shadow-[inset_0_0_0_1px_#e2e2e2]';

/** Betting phase: chip tray, a −/+ bet stepper, and a full-width DEAL. Short stacks get a single ALL-IN. */
export function BetControls({ state, onSetBet, onDeal, onReset }: Props) {
  const cash = state.cashCents;
  const bet = state.betCents;

  if (cash === 0) {
    return (
      <div className="flex flex-col gap-2">
        <div className="text-center text-[14px] text-ink/70">
          Bankroll is <b className="text-rose-700">$0</b>. Stats stay; the bankroll starts over.
        </div>
        <button onClick={onReset} className={`${primary} min-h-[56px] text-[17px]`}>
          RESET TO {fmtUsd(STARTING_BANKROLL_CENTS)}
        </button>
      </div>
    );
  }

  if (isShortStack(cash)) {
    return (
      <div className="flex flex-col gap-2">
        <div className="text-center text-[13px] leading-snug text-ink/70">
          {fmtUsd(cash)} is under the $250 minimum. Play it all-in; lose it and you can reset.
        </div>
        <button
          onClick={() => {
            if (bet !== cash) onSetBet(cash);
            onDeal();
          }}
          className={`${primary} min-h-[60px] text-[18px]`}
        >
          ALL-IN {fmtUsd(cash)} & DEAL
        </button>
      </div>
    );
  }

  const maxAffordable = Math.min(MAX_BET_CENTS, Math.floor(cash / BET_STEP_CENTS) * BET_STEP_CENTS);
  const add = (c: number) => onSetBet(Math.min(maxAffordable, bet + c));
  const valid = isValidBet(bet, cash);
  // − steps $50 down to the $250 minimum, then clears; + jumps straight to the minimum, then steps $50.
  const lower = bet > MIN_BET_CENTS ? Math.max(MIN_BET_CENTS, bet - BET_STEP_CENTS) : 0;
  const raise = bet < MIN_BET_CENTS ? MIN_BET_CENTS : Math.min(maxAffordable, bet + BET_STEP_CENTS);
  const round = `press-icon flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${quiet} disabled:opacity-35`;
  const edge = `${btn} ${quiet} shrink-0 px-3.5 text-[13px]`;

  return (
    <div className="flex flex-col gap-2.5 short:gap-1.5">
      {/* Chip tray: tap a chip to add it to the bet. */}
      <div className="flex items-center justify-around">
        {[5000, 10000, 25000, 50000].map((c) => (
          <button
            key={c}
            onClick={() => add(c)}
            disabled={bet + c > maxAffordable}
            aria-label={`Add ${fmtUsd(c)}`}
            className="press-icon flex h-[52px] w-[52px] items-center justify-center rounded-full drop-shadow-[0_3px_4px_rgba(0,0,0,0.18)] disabled:opacity-30 short:h-11 short:w-11"
          >
            <Chip cents={c} size={50} />
          </button>
        ))}
      </div>
      {/* Stepper: the bet itself, with − and + in $50 steps and the table limits at the ends. */}
      <div className="flex items-center gap-1.5">
        <button onClick={() => onSetBet(MIN_BET_CENTS)} disabled={bet === MIN_BET_CENTS} className={edge}>
          Min
        </button>
        <button onClick={() => onSetBet(lower)} disabled={bet === 0} aria-label="Lower bet" className={round}>
          <IconMinus />
        </button>
        <div className="wide min-w-0 flex-1 text-center text-[24px] font-black tabular text-ink" aria-live="polite">
          {fmtUsd(bet)}
        </div>
        <button onClick={() => onSetBet(raise)} disabled={bet >= maxAffordable} aria-label="Raise bet" className={round}>
          <IconPlus />
        </button>
        <button onClick={() => onSetBet(maxAffordable)} disabled={bet === maxAffordable} aria-label={maxPresetLabel(maxAffordable)} className={edge}>
          Max
        </button>
      </div>
      <button onClick={onDeal} disabled={!valid} className={`${primary} min-h-[60px] text-[18px]`}>
        {valid ? `DEAL ${fmtUsd(bet)}` : bet === 0 ? 'PLACE A BET' : bet < MIN_BET_CENTS ? `MIN $250 (${fmtUsd(bet)})` : `MAX ${fmtUsd(maxAffordable)}`}
        {valid && <ReserveNote cash={cash} bet={bet} />}
      </button>
    </div>
  );
}

/** Shown inside the deal button, so it costs no height. */
function ReserveNote({ cash, bet }: { cash: number; bet: number }) {
  const note = reserveNote(cash, bet);
  if (!note) return null;
  return <span className="mt-0.5 block text-[11px] font-bold tracking-normal text-gold-soft" style={{ fontStretch: '100%' }}>{note}</span>;
}

/** After settlement: one tap to rebet at Vegas speed, or change the bet. */
export function SettledBar({
  state,
  onSetBet,
  onRebetDeal,
  onChangeBet,
  onReset,
}: {
  state: GameState;
  onSetBet: (cents: number) => void;
  onRebetDeal: () => void;
  onChangeBet: () => void;
  onReset: () => void;
}) {
  const cash = state.cashCents;
  if (cash === 0) {
    return <BetControls state={state} onSetBet={() => {}} onDeal={() => {}} onReset={onReset} />;
  }
  const bet = state.betCents;
  const short = isShortStack(cash);
  return (
    <div className="flex flex-col gap-1.5">
      <button
        onClick={() => {
          // A short stack always deals its whole stack, whatever bet an older save carried.
          if (short && bet !== cash) onSetBet(cash);
          onRebetDeal();
        }}
        disabled={!short && !isValidBet(bet, cash)}
        className={`${primary} min-h-[62px] text-[18px]`}
      >
        {short ? `ALL-IN ${fmtUsd(cash)} & DEAL` : `REBET ${fmtUsd(bet)} & DEAL`}
        {!short && <ReserveNote cash={cash} bet={bet} />}
      </button>
      {!short && (
        <button onClick={onChangeBet} className={`${btn} ${quiet} w-full text-[15px]`}>
          Change bet
        </button>
      )}
    </div>
  );
}
