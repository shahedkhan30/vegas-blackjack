import { fmtUsd } from '../engine/money';
import type { GameState } from '../engine/types';
import { IconGear, IconGrid, IconScore, IconSound } from './Icons';

interface Props {
  state: GameState;
  displayCashCents: number;
  cheatDisabled: boolean;
  /** Dealer reveal running: Scorecard and Settings stay shut until the cards are on screen. */
  sheetsLocked?: boolean;
  onSound: () => void;
  onScore: () => void;
  onCheat: () => void;
  onSettings: () => void;
}

const icon = 'flex h-11 w-11 items-center justify-center rounded-full text-gold-soft active:bg-white/10 disabled:text-white/20';

export function TopHud({ state, displayCashCents, cheatDisabled, sheetsLocked = false, onSound, onScore, onCheat, onSettings }: Props) {
  const st = state.stats;
  const acc = st.decisions ? `${Math.round((st.correct / st.decisions) * 100)}%` : '—';
  const onFelt = state.round && !state.round.complete ? state.hands.reduce((a, h) => a + (h.netCents === null ? h.betCents : 0), 0) : 0;
  return (
    <header className="obsidian flex h-12 shrink-0 items-center justify-between border-b border-gold/25 pl-3 pr-1">
      <div className="flex min-w-0 items-center gap-3">
        <div className="leading-none">
          <div className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/40">Bankroll</div>
          <div className="mt-0.5 font-serif text-[19px] font-bold tabular text-ivory">{fmtUsd(displayCashCents)}</div>
        </div>
        <div className="whitespace-nowrap text-[10.5px] leading-[1.25] tabular">
          <div className="text-white/50">
            Acc <span className="font-bold text-emerald-300">{acc}</span>
          </div>
          <div className="text-white/50">
            Tax <span className="font-bold text-rose-300">{st.mistakeTaxCents ? fmtUsd(-st.mistakeTaxCents) : '$0'}</span>
          </div>
        </div>
        {onFelt > 0 && <div className="hidden whitespace-nowrap text-[10px] text-white/40 min-[410px]:block">+{fmtUsd(onFelt)} on felt</div>}
      </div>
      <nav className="flex shrink-0 items-center">
        <button className={icon} onClick={onSound} aria-label={state.settings.sound ? 'Mute sound' : 'Unmute sound'}>
          <IconSound muted={!state.settings.sound} />
        </button>
        <button className={icon} onClick={onScore} disabled={sheetsLocked} aria-label="Scorecard">
          <IconScore />
        </button>
        <button className={icon} onClick={onCheat} disabled={cheatDisabled} aria-label={cheatDisabled ? 'Cheat sheet (locked mid-hand in Hard Mode)' : 'Cheat sheet'}>
          <IconGrid />
        </button>
        <button className={icon} onClick={onSettings} disabled={sheetsLocked} aria-label="Settings">
          <IconGear />
        </button>
      </nav>
    </header>
  );
}
