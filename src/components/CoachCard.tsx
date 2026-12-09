import type { CoachCard as Coach } from '../engine/types';
import { IconClose } from './Icons';

/** "Cost $12" -> "$12"; anything else (Count play, Close call) -> null. */
export function costOf(evLine: string): string | null {
  return evLine.startsWith('Cost ') ? evLine.slice(5) : null;
}

/**
 * House Coach as a printed ticket on the felt: a red stub with what the mistake cost, the right
 * move, and one short reason. It prints in (ticket-in) and rests at a slight tilt.
 */
export function CoachCard({ coach, onDismiss }: { coach: Coach; onDismiss: () => void }) {
  const cost = costOf(coach.evLine);
  return (
    <div
      key={coach.id}
      role="alert"
      aria-label={`${coach.verdict}. ${coach.anchor} ${coach.evLine}`}
      className="ticket-in relative flex w-full max-w-[360px] overflow-hidden rounded-2xl bg-white text-ink shadow-[0_10px_28px_rgba(0,0,0,0.35)]"
    >
      <div className="flex min-w-[72px] max-w-[104px] shrink-0 items-center justify-center border-r-2 border-dashed border-white/40 bg-casino-red px-2.5 text-white">
        <span className="text-center text-[16px] font-black leading-tight tabular" style={{ fontStretch: '112%' }}>{cost ? `−${cost}` : coach.evLine.length <= 10 ? coach.evLine : '!'}</span>
      </div>
      <div className="flex min-h-[56px] min-w-0 flex-1 flex-col justify-center py-2 pl-3 pr-11">
        <div className="wide text-[17px] font-black leading-tight max-[359px]:text-[15px]">{coach.verdict}</div>
        <div className="mt-0.5 text-[13px] leading-snug text-ink/65">
          {coach.blocked && <span className="font-semibold text-ink">Tap {buttonName(coach.verdict.split(',')[0])} to continue. </span>}
          {coach.anchor}
        </div>
      </div>
      <button onClick={onDismiss} className="press-icon absolute inset-y-0 right-0 flex w-11 items-center justify-center text-ink/45 active:text-ink" aria-label="Dismiss coach card">
        <IconClose />
      </button>
    </div>
  );
}

/** The coach's verdict word as the button spells it: HIT and STAND are the big buttons, the rest are pills. */
function buttonName(word: string): string {
  const w = word.trim();
  if (w === 'HIT' || w === 'STAND') return w;
  return w.charAt(0) + w.slice(1).toLowerCase();
}
