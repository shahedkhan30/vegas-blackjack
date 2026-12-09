import type { MoveAvailability } from '../engine/gameReducer';
import type { PlayerMove } from '../engine/types';

interface Props {
  avail: MoveAvailability;
  onMove: (m: PlayerMove) => void;
  /** Guided mode Peek Strategy: ring the basic-strategy button. */
  hint: PlayerMove | null;
  clockMs: number | null;
  clockTotalMs: number;
}

const base = 'relative flex flex-col items-center justify-center rounded-xl font-extrabold tracking-wide transition-transform active:scale-[0.97] disabled:active:scale-100';

export function ActionBar({ avail, onMove, hint, clockMs, clockTotalMs }: Props) {
  const ring = (m: PlayerMove) => (hint === m ? 'ring-[3px] ring-gold-soft ring-offset-2 ring-offset-[#0b100e]' : '');
  const secondary: { m: PlayerMove; label: string }[] = [
    { m: 'double', label: 'DOUBLE' },
    { m: 'split', label: 'SPLIT' },
    { m: 'surrender', label: 'SURRENDER' },
  ];
  return (
    <div className="flex flex-col gap-2">
      {clockMs !== null && <ShotClockBar ms={clockMs} total={clockTotalMs} />}
      <div className="grid grid-cols-3 gap-1.5">
        {secondary.map(({ m, label }) => {
          const a = avail[m];
          return (
            <button
              key={m}
              onClick={() => onMove(m)}
              disabled={!a.ok}
              className={`${base} min-h-[50px] bg-white/[0.08] text-[13px] text-white disabled:bg-white/[0.03] disabled:text-white/30 ${ring(m)}`}
            >
              {label}
              {!a.ok && a.reason && <span className="mt-0.5 text-[9.5px] font-semibold tracking-normal text-white/35">{a.reason}</span>}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-4">
        <button
          onClick={() => onMove('hit')}
          disabled={!avail.hit.ok}
          className={`${base} min-h-[60px] bg-gradient-to-b from-emerald-600 to-emerald-800 text-[19px] text-white shadow-[0_6px_18px_rgba(16,122,79,0.35)] disabled:opacity-40 ${ring('hit')}`}
        >
          HIT
        </button>
        <button
          onClick={() => onMove('stand')}
          disabled={!avail.stand.ok}
          className={`${base} min-h-[60px] bg-gradient-to-b from-rose-700 to-rose-900 text-[19px] text-white shadow-[0_6px_18px_rgba(159,29,45,0.35)] disabled:opacity-40 ${ring('stand')}`}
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
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
        <div className={`h-full rounded-full ${pct > 0.3 ? 'bg-gold' : 'bg-rose-500'}`} style={{ width: `${pct * 100}%`, transition: 'width 100ms linear' }} />
      </div>
      <span className={`w-[92px] text-right text-[11px] font-bold tabular ${late ? 'text-rose-400' : 'text-white/60'}`}>
        {late ? 'DEALER WAITING' : `${Math.ceil(ms / 1000)}s`}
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
      <div className="absolute inset-x-0 top-0 h-[3px] bg-white/10">
        <div className={`h-full ${pct > 0.3 ? 'bg-gold' : 'bg-rose-500'}`} style={{ width: `${pct * 100}%`, transition: 'width 100ms linear' }} />
      </div>
      <span className={`absolute right-2.5 top-2 text-[11px] font-bold tabular ${late ? 'text-rose-400' : 'text-white/60'}`}>
        {late ? 'DEALER WAITING' : `${Math.ceil(ms / 1000)}s`}
      </span>
    </>
  );
}
