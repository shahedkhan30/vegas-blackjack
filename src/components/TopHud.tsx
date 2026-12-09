import { fmtShort, fmtUsd } from '../engine/money';
import type { GameState } from '../engine/types';
import { IconChart, IconDrill, IconSliders, IconStats } from './Icons';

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

const icon = 'press-icon flex h-11 w-10 items-center justify-center rounded-full text-ink active:bg-ink/10 disabled:text-ink/25';

export function TopHud({ state, displayCashCents, cheatDisabled, sheetsLocked = false, onDrill, onScore, onCheat, onSettings }: Props) {
  const st = state.stats;
  const acc = st.decisions ? `${Math.round((st.correct / st.decisions) * 100)}%` : '—';
  const mistakes = st.mistakeTaxCents ? fmtShort(-Math.max(100, Math.round(st.mistakeTaxCents / 100) * 100)) : null;
  return (
    <header className="flex h-14 shrink-0 items-center justify-between pl-4 pr-1.5 short:h-12">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="leading-none">
          <div className="text-[11px] font-semibold text-ink/50">Bankroll</div>
          <div className="wide mt-0.5 text-[22px] font-black tabular text-ink">{fmtUsd(displayCashCents)}</div>
        </div>
        {/* Accuracy over what mistakes cost: lined up with the label and the amount beside them. */}
        {st.decisions > 0 && (
        <div className="flex flex-col gap-1 whitespace-nowrap text-[12px] font-bold leading-none tabular max-[339px]:hidden">
          <div className="flex items-center gap-1.5 text-ink" aria-label={`Accuracy ${acc}`}>
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
            {acc}
          </div>
          {mistakes && (
            <div className="pl-3.5 text-rose-700" aria-label={`Lost to mistakes ${mistakes}`}>
              {mistakes}
            </div>
          )}
        </div>
        )}
      </div>
      <nav className="flex shrink-0 items-center">
        <button className={icon} onClick={onDrill} disabled={sheetsLocked} aria-label="Tough hands drill">
          <IconDrill />
        </button>
        <button className={icon} onClick={onScore} disabled={sheetsLocked} aria-label="Scorecard">
          <IconStats />
        </button>
        <button className={`${icon} ${cheatDisabled ? 'text-ink/30' : ''}`} onClick={onCheat} disabled={sheetsLocked} aria-label={cheatDisabled ? 'Cheat sheet (opens between hands in Hard mode)' : 'Cheat sheet'}>
          <IconChart />
        </button>
        <button className={icon} onClick={onSettings} disabled={sheetsLocked} aria-label="Settings">
          <IconSliders />
        </button>
      </nav>
    </header>
  );
}
