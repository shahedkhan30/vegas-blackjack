import { IconDouble, IconSplit, IconSurrender } from './Icons';
import type { MoveAvailability } from '../engine/gameReducer';
import type { PlayerMove } from '../engine/types';

interface Props {
  avail: MoveAvailability;
  onMove: (m: PlayerMove) => void;
  /** Guided mode Peek Strategy: ring the basic-strategy button. */
  hint: PlayerMove | null;
  clockMs: number | null;
  clockTotalMs: number;
  /** Dealer's turn: same buttons, dimmed and inert, with a status line where the pills were. */
  waiting?: boolean;
}

/** Reasons that only say the move doesn't apply to this hand: the pill is hidden instead of greyed out. */
const NOT_THIS_HAND = new Set(['Not a pair', 'Not offered', 'After split', 'First 2 cards', '2 cards only', 'Split Aces', 'No resplit Aces', 'No DAS']);

/**
 * Doubles, splits and surrender sit above as small pills (only the ones this hand can use; a pill
 * you can't afford stays, dimmed, with what it needs). HIT and STAND own the thumb zone.
 */
export function ActionBar({ avail, onMove, hint, clockMs, clockTotalMs, waiting = false }: Props) {
  const ring = (m: PlayerMove) => (hint === m ? 'ring-[3px] ring-gold-ink ring-offset-2 ring-offset-page' : '');
  const secondary: { m: PlayerMove; label: string; Icon: typeof IconDouble }[] = [
    { m: 'double', label: 'Double', Icon: IconDouble },
    { m: 'split', label: 'Split', Icon: IconSplit },
    { m: 'surrender', label: 'Surrender', Icon: IconSurrender },
  ];
  const shown = waiting ? [] : secondary.filter(({ m }) => avail[m].ok || !NOT_THIS_HAND.has(avail[m].reason ?? ''));
  return (
    <div className="flex flex-col gap-2.5 short:gap-2">
      {clockMs !== null && <ShotClockBar ms={clockMs} total={clockTotalMs} />}
      <div className="flex min-h-[44px] items-center gap-2 [justify-content:safe_center] short:min-h-[40px]">
        {waiting && <span className="text-[14px] font-semibold text-on-page/55">Dealer's turn…</span>}
        {shown.map(({ m, label, Icon }) => {
          const a = avail[m];
          return (
            <button
              key={m}
              onClick={() => onMove(m)}
              disabled={!a.ok}
              aria-label={a.ok ? label : `${label}: ${a.reason}`}
              className={`press flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white pl-3 pr-4 short:min-h-[40px] text-[15px] font-bold text-ink shadow-[inset_0_0_0_1px_#e2e2e2] disabled:pl-4 disabled:text-ink/35 ${ring(m)}`}
            >
              {a.ok && <Icon />}
              {/* A pill you can't afford says what it needs on a second line, so the row never outgrows the screen. */}
              <span className="flex flex-col items-start leading-none">
                {label}
                {!a.ok && a.reason && <span className="mt-0.5 text-[11px] font-semibold text-rose-700/80">{a.reason}</span>}
              </span>
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => onMove('hit')}
          disabled={waiting || !avail.hit.ok}
          className={`press wide min-h-[62px] rounded-full bg-casino-red short:min-h-[54px] text-[22px] font-black text-white shadow-[0_6px_16px_rgba(200,16,46,0.3)] disabled:opacity-40 ${ring('hit')}`}
        >
          HIT
        </button>
        <button
          onClick={() => onMove('stand')}
          disabled={waiting || !avail.stand.ok}
          className={`press wide min-h-[62px] rounded-full bg-ink short:min-h-[54px] text-[22px] font-black text-white shadow-[0_6px_16px_rgba(0,0,0,0.25)] disabled:opacity-40 ${ring('stand')}`}
        >
          STAND
        </button>
      </div>
    </div>
  );
}

export function ShotClockBar({ ms, total }: { ms: number; total: number }) {
  const pct = Math.max(0, Math.min(1, ms / total));
  const late = ms === 0;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-on-page/10">
        <div className={`h-full origin-left rounded-full ${pct > 0.3 ? 'bg-gold' : 'bg-rose-500'}`} style={{ transform: `scaleX(${pct})`, transition: 'transform 100ms linear' }} />
      </div>
      <span className={`w-[110px] text-right text-[12px] font-bold tabular ${late ? 'text-loss' : 'text-on-page/55'}`}>
        {late ? 'Dealer waiting' : `${Math.ceil(ms / 1000)}s`}
      </span>
    </div>
  );
}

/** Zero-height variant for sheets: a strip along the top edge plus a corner readout (parent must be relative). */
export function ShotClockStrip({ ms, total }: { ms: number; total: number }) {
  const pct = Math.max(0, Math.min(1, ms / total));
  const late = ms === 0;
  return (
    <>
      <div className="absolute inset-x-0 top-0 h-[3px] bg-ink/10">
        <div className={`h-full origin-left ${pct > 0.3 ? 'bg-gold' : 'bg-rose-500'}`} style={{ transform: `scaleX(${pct})`, transition: 'transform 100ms linear' }} />
      </div>
      <span className={`absolute right-2.5 top-2 text-[11px] font-bold tabular ${late ? 'text-rose-700' : 'text-ink/55'}`}>
        {late ? 'Dealer waiting' : `${Math.ceil(ms / 1000)}s`}
      </span>
    </>
  );
}
