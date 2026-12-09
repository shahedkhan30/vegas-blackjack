import type { CoachCard as Coach } from '../engine/types';
import { IconClose } from './Icons';

/** House Coach: verdict, dealer-upcard anchor, dollar EV leak, Vegas leak tag. */
export function CoachCard({ coach, onDismiss }: { coach: Coach; onDismiss: () => void }) {
  return (
    <div
      key={coach.id}
      role="alert"
      className="slide-down sheet-scroll relative flex max-h-full min-h-0 flex-col rounded-xl border border-amber-400/50 bg-[#1a0f0c]/95 px-3 py-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.55)]"
    >
      <button
        onClick={onDismiss}
        className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-white/60 active:text-white"
        aria-label="Dismiss coach card"
      >
        <IconClose />
      </button>
      <div className="pr-9 text-[13.5px] font-extrabold leading-tight text-amber-300">{coach.verdict}</div>
      <div className="mt-1 text-[11.5px] leading-snug text-white/80">{coach.anchor}</div>
      <div className="mt-1 text-[12px] font-bold leading-tight text-rose-300 tabular">{coach.evLine}</div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-2 py-px text-[9.5px] font-bold uppercase tracking-wider text-amber-200">{coach.category}</span>
        {coach.blocked && <span className="text-[11px] font-semibold text-white/70">Tap the right move to continue</span>}
      </div>
    </div>
  );
}
