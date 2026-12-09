import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconClose } from './Icons';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  tall?: boolean;
}

/** Sheet exit time; matches .sheet-panel[data-state='closed'] in index.css. */
export const SHEET_EXIT_MS = 200;
/** A flick faster than this (px/ms) dismisses, however short the drag. */
const FLICK_VELOCITY = 0.11;
const DISMISS_DISTANCE = 80;

/** Upward drag past the top: the further you pull, the less it moves. */
function rubberBand(d: number): number {
  return d >= 0 ? d : -Math.sqrt(-d) * 2;
}

/**
 * Full-width mobile bottom sheet: drag the handle down (or flick it) to dismiss, tap the handle or
 * outside to close. Enters on the iOS drawer curve, exits faster, and snaps back if the drag is short.
 */
export function Sheet({ title, onClose, children, tall = false }: Props) {
  const drag = useRef<{ y: number; t: number; id: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [state, setState] = useState<'closed' | 'open'>('closed');
  const closing = useRef(false);

  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Mount closed, flush that style, then open: the enter transition runs without waiting on a frame.
    panel.current?.getBoundingClientRect();
    setState('open');
  }, []);

  const closeBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      opener?.focus?.({ preventScroll: true });
    };
  }, []);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    setDragging(false);
    setOffset(0);
    setState('closed');
    setTimeout(onClose, SHEET_EXIT_MS);
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  const onDown = (e: React.PointerEvent) => {
    if (drag.current) return; // ignore a second finger mid-drag
    drag.current = { y: e.clientY, t: performance.now(), id: e.pointerId };
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); // keep the drag if the finger leaves the handle
    } catch {
      /* pointer already released */
    }
    setDragging(true);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current || e.pointerId !== drag.current.id) return;
    setOffset(rubberBand(e.clientY - drag.current.y));
  };
  const onUp = (e: React.PointerEvent) => {
    if (!drag.current || e.pointerId !== drag.current.id) return;
    const d = e.clientY - drag.current.y;
    const velocity = d / Math.max(1, performance.now() - drag.current.t);
    drag.current = null;
    setDragging(false);
    if (d > DISMISS_DISTANCE || velocity > FLICK_VELOCITY || Math.abs(d) < 6) close();
    else setOffset(0); // transition carries it back
  };
  const onCancel = () => {
    drag.current = null;
    setDragging(false);
    setOffset(0);
  };

  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end">
      <div className="sheet-backdrop absolute inset-0 bg-black/45" data-state={state} onClick={close} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-state={state}
        data-dragging={dragging}
        className={`sheet-panel relative flex flex-col rounded-t-[28px] bg-sheet text-ink shadow-[0_-10px_40px_rgba(0,0,0,0.2)] ${tall ? 'h-[92%]' : 'max-h-[88%]'}`}
        style={{ transform: state === 'open' && offset ? `translateY(${offset}px)` : undefined, paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div
          className="flex h-7 shrink-0 cursor-grab items-center justify-center"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onCancel}
          style={{ touchAction: 'none' }}
          aria-label="Drag down to close"
        >
          <div className="h-1.5 w-11 rounded-full bg-ink/15" />
        </div>
        <div className="flex shrink-0 items-center justify-between px-4 pb-2">
          <h2 className="wide text-[24px] font-black text-ink">{title}</h2>
          <button ref={closeBtn} onClick={close} className="press-icon -mr-2 flex h-11 w-11 items-center justify-center rounded-full bg-white text-ink/70 shadow-sm active:bg-ink/10" aria-label="Close">
            <IconClose />
          </button>
        </div>
        <div className="sheet-scroll min-h-0 flex-1 px-4 pb-5">{children}</div>
      </div>
    </div>
  );
}

export function Toggle({ label, sub, checked, onChange, disabled = false }: { label: string; sub?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-[56px] w-full items-center justify-between gap-3 border-b border-ink/[0.06] px-4 py-2 text-left last:border-b-0 disabled:opacity-40"
    >
      <span>
        <span className="block text-[16px] font-semibold text-ink">{label}</span>
        {sub && <span className="block text-[12.5px] text-ink/50">{sub}</span>}
      </span>
      <span className={`relative h-[30px] w-[50px] shrink-0 rounded-full transition-colors ${checked ? 'bg-felt' : 'bg-ink/15'}`}>
        <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-white shadow transition-transform duration-200 ease-(--ease-out) motion-reduce:transition-none ${checked ? 'translate-x-[23px]' : 'translate-x-[3px]'}`} />
      </span>
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange, disabled = false }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div className={`flex rounded-full bg-ink/[0.06] p-1 ${disabled ? 'opacity-40' : ''}`}>
      {options.map((o) => (
        <button
          key={o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={`press min-h-[44px] flex-1 whitespace-nowrap rounded-full px-2 text-[14px] font-bold ${value === o.value ? 'bg-white text-ink shadow-sm' : 'text-ink/55'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
