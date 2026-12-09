import type { CoachCard as Coach } from '../engine/types';
import { IconClose } from './Icons';

/** "Cost $12" -> "$12"; anything else (Count play, Close call) -> null. */
export function costOf(evLine: string): string | null {
  return evLine.startsWith('Cost ') ? evLine.slice(5) : null;
}

/** House Coach, two lines: "HIT, not stand  −$12" then one short reason. The leak tag lives in the Scorecard. */
export function CoachCard({ coach, onDismiss }: { coach: Coach; onDismiss: () => void }) {
  const cost = costOf(coach.evLine);
  return (
    <div
      key={coach.id}
      role="alert"
      aria-label={`${coach.verdict}. ${coach.anchor} ${coach.evLine}`}
      className="slide-down relative flex min-h-[44px] flex-col justify-center rounded-xl border border-amber-400/50 bg-[#1a0f0c]/95 py-1.5 pl-3 pr-11 shadow-[0_8px_30px_rgba(0,0,0,0.55)]"
    >
      <button
        onClick={onDismiss}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-white/60 active:text-white"
        aria-label="Dismiss coach card"
      >
        <IconClose />
      </button>
      <div className="flex flex-wrap items-baseline gap-x-2 whitespace-nowrap">
        <span className="text-[15px] font-extrabold leading-tight text-amber-300 max-[359px]:text-[14px]">{coach.verdict}</span>
        {cost ? (
          <span className="shrink-0 tabular text-[13px] font-bold text-rose-300">−{cost}</span>
        ) : (
          coach.evLine.length <= 16 && <span className="shrink-0 text-[11px] font-semibold text-white/45">{coach.evLine}</span>
        )}
      </div>
      <div className="mt-0.5 text-[12.5px] leading-snug text-white/75">
        {coach.blocked && <span className="font-semibold text-white">Tap {coach.verdict.split(',')[0]} to continue. </span>}
        {coach.anchor}
      </div>
    </div>
  );
}
