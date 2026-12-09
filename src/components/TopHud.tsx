import { fmtShort, fmtUsd } from '../engine/money';
import type { GameState } from '../engine/types';
import { IconChart, IconLearn, IconSliders, IconStats } from './Icons';

interface Props {
  state: GameState;
  displayCashCents: number;
  cheatDisabled: boolean;
  /** Dealer reveal running: Scorecard and Settings stay shut until the cards are on screen. */
  sheetsLocked?: boolean;
  onDrill: () => void;
  onScore: () => void;
  onCheat: () => void;
  onSettings: () => void;
}

const icon = 'press-icon flex h-11 w-10 items-center justify-center rounded-full text-on-page active:bg-on-page/10 disabled:text-on-page/25';

export function TopHud({ state, displayCashCents, cheatDisabled, sheetsLocked = false, onDrill, onScore, onCheat, onSettings }: Props) {
  const st = state.stats;
  const acc = st.decisions ? `${Math.round((st.correct / st.decisions) * 100)}%` : '—';
  const mistakes = st.mistakeTaxCents ? fmtShort(-Math.max(100, Math.round(st.mistakeTaxCents / 100) * 100)) : null;
  return (
    // Accuracy and mistake cost share one line with the Bankroll label, so the amount gets the full row on any phone.
    <header className="flex shrink-0 items-end justify-between pb-4 pl-4 pr-1.5 pt-2 short:pb-2 short:pt-0">
      <div className="min-w-0 leading-none">
        <div className="flex h-4 items-center gap-2.5 whitespace-nowrap text-[11px] font-semibold text-on-page/50">
          Bankroll
          {st.decisions > 0 && (
            <span className="flex items-center gap-2 text-[12px] font-bold tabular max-[329px]:hidden">
              <span className="flex items-center gap-1 text-on-page" aria-label={`Accuracy ${acc}`}>
                <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
                {acc}
              </span>
              {mistakes && (
                <span className="text-loss" aria-label={`Lost to mistakes ${mistakes}`}>
                  {mistakes}
                </span>
              )}
            </span>
          )}
        </div>
        <div className="wide mt-1 text-[22px] font-black tabular text-on-page">{fmtUsd(displayCashCents)}</div>
      </div>
      <nav className="flex shrink-0 items-center">
        <button className={icon} onClick={onDrill} disabled={sheetsLocked} aria-label="Learn the game">
          <IconLearn />
        </button>
        <button className={icon} onClick={onScore} disabled={sheetsLocked} aria-label="Scorecard">
          <IconStats />
        </button>
        <button className={`${icon} ${cheatDisabled ? 'text-on-page/30' : ''}`} onClick={onCheat} disabled={sheetsLocked} aria-label={cheatDisabled ? 'Cheat sheet (opens between hands in Hard mode)' : 'Cheat sheet'}>
          <IconChart />
        </button>
        <button className={icon} onClick={onSettings} disabled={sheetsLocked} aria-label="Settings">
          <IconSliders />
        </button>
      </nav>
    </header>
  );
}
