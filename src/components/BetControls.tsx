import { BET_STEP_CENTS, isShortStack, isValidBet, MAX_BET_CENTS, MIN_BET_CENTS, normalizeBet } from '../engine/rules';
import { fmtUsd } from '../engine/money';
import type { GameState } from '../engine/types';
import { Chip } from './ChipStack';

interface Props {
  state: GameState;
  onSetBet: (cents: number) => void;
  onDeal: () => void;
  onOpenSettings: () => void;
}

const btn = 'min-h-[48px] rounded-xl font-bold active:scale-[0.97] transition-transform disabled:opacity-35 disabled:active:scale-100';

/** Betting phase: presets, chip tray, and a full-width DEAL. Short stacks get a single ALL-IN. */
export function BetControls({ state, onSetBet, onDeal, onOpenSettings }: Props) {
  const cash = state.cashCents;
  const bet = state.betCents;

  if (cash === 0) {
    return (
      <div className="flex flex-col gap-2">
        <div className="text-center text-[13px] text-white/70">
          Bankroll is <b className="text-rose-300">$0</b>. Reset to $10,000 is unlocked in Settings.
        </div>
        <button onClick={onOpenSettings} className={`${btn} w-full bg-gold text-black`}>
          OPEN SETTINGS TO RESET
        </button>
      </div>
    );
  }

  if (isShortStack(cash)) {
    return (
      <div className="flex flex-col gap-2">
        <div className="text-center text-[12.5px] leading-snug text-white/70">
          Short stack: {fmtUsd(cash)} is under the $250 minimum. Play it ALL-IN to win back into action or hit $0 to unlock reset.
        </div>
        <button
          onClick={() => {
            if (bet !== cash) onSetBet(cash);
            onDeal();
          }}
          className={`${btn} min-h-[56px] w-full bg-gradient-to-b from-gold-soft to-gold text-[17px] tracking-wide text-black shadow-[0_6px_20px_rgba(201,164,76,0.35)]`}
        >
          ALL-IN {fmtUsd(cash)} & DEAL
        </button>
      </div>
    );
  }

  const maxAffordable = Math.min(MAX_BET_CENTS, Math.floor(cash / BET_STEP_CENTS) * BET_STEP_CENTS);
  const add = (c: number) => onSetBet(Math.min(maxAffordable, bet + c));
  const valid = isValidBet(bet, cash);
  const rebet = normalizeBet(state.lastBetCents, cash);
  const presets: { label: string; value: number; disabled?: boolean }[] = [
    { label: 'Min $250', value: MIN_BET_CENTS },
    { label: '$500', value: 50000, disabled: maxAffordable < 50000 },
    { label: 'Max $1K', value: maxAffordable, disabled: maxAffordable < MAX_BET_CENTS && maxAffordable === MIN_BET_CENTS },
    { label: 'Rebet', value: rebet },
    { label: 'Clear', value: 0 },
  ];

  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-5 gap-1.5">
        {presets.map((p) => (
          <button
            key={p.label}
            disabled={p.disabled}
            onClick={() => onSetBet(p.value)}
            className={`${btn} bg-white/[0.07] px-0.5 text-[12px] text-white/85 ${p.value === bet && p.label !== 'Clear' && p.label !== 'Rebet' ? 'ring-1 ring-gold/70' : ''}`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {[5000, 10000, 25000, 50000].map((c) => (
          <button
            key={c}
            onClick={() => add(c)}
            disabled={bet + c > maxAffordable}
            aria-label={`Add ${fmtUsd(c)}`}
            className={`${btn} flex items-center justify-center gap-1 bg-black/40 text-[12px] text-white/90`}
          >
            <Chip cents={c} size={30} />
            <span>+{fmtUsd(c)}</span>
          </button>
        ))}
      </div>
      <button
        onClick={onDeal}
        disabled={!valid}
        className={`${btn} min-h-[54px] w-full bg-gradient-to-b from-gold-soft to-gold text-[17px] tracking-wide text-black shadow-[0_6px_20px_rgba(201,164,76,0.3)]`}
      >
        {valid ? `DEAL ${fmtUsd(bet)}` : bet === 0 ? 'PLACE A BET' : bet < MIN_BET_CENTS ? `MIN $250 (${fmtUsd(bet)})` : `MAX ${fmtUsd(maxAffordable)}`}
      </button>
    </div>
  );
}

/** After settlement: one tap to rebet at Vegas speed, or change the bet. */
export function SettledBar({ state, onRebetDeal, onChangeBet, onOpenSettings }: { state: GameState; onRebetDeal: () => void; onChangeBet: () => void; onOpenSettings: () => void }) {
  const cash = state.cashCents;
  if (cash === 0) {
    return <BetControls state={state} onSetBet={() => {}} onDeal={() => {}} onOpenSettings={onOpenSettings} />;
  }
  const bet = state.betCents;
  const short = isShortStack(cash);
  return (
    <div className="flex flex-col gap-1.5">
      <button
        onClick={onRebetDeal}
        disabled={!isValidBet(bet, cash)}
        className={`${btn} min-h-[56px] w-full bg-gradient-to-b from-gold-soft to-gold text-[17px] tracking-wide text-black shadow-[0_6px_20px_rgba(201,164,76,0.3)]`}
      >
        {short ? `ALL-IN ${fmtUsd(cash)} & DEAL` : `REBET ${fmtUsd(bet)} & DEAL`}
      </button>
      {!short && (
        <button onClick={onChangeBet} className={`${btn} w-full bg-white/[0.07] text-[14px] text-white/85`}>
          CHANGE BET
        </button>
      )}
    </div>
  );
}
