import { useRef, useState, type ReactNode } from 'react';
import { IconClose } from './Icons';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  tall?: boolean;
}

/** Full-width mobile bottom sheet: drag handle (drag down or tap) and tap-outside dismiss. Scrolls inside, never the page. */
export function Sheet({ title, onClose, children, tall = false }: Props) {
  const startY = useRef<number | null>(null);
  const [drag, setDrag] = useState(0);

  const onDown = (e: React.PointerEvent) => {
    startY.current = e.clientY;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (startY.current === null) return;
    setDrag(Math.max(0, e.clientY - startY.current));
  };
  const onUp = () => {
    if (startY.current === null) return;
    const d = drag;
    startY.current = null;
    setDrag(0);
    if (d > 80 || d < 6) onClose();
  };

  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/60 fade-in" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-label={title}
        className={`relative sheet-up flex flex-col rounded-t-2xl border-t border-gold/40 bg-[#0d1512] ${tall ? 'h-[92%]' : 'max-h-[88%]'}`}
        style={{ transform: drag ? `translateY(${drag}px)` : undefined, paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div
          className="flex h-7 shrink-0 cursor-grab items-center justify-center"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => {
            startY.current = null;
            setDrag(0);
          }}
          style={{ touchAction: 'none' }}
          aria-label="Drag down to close"
        >
          <div className="h-1.5 w-11 rounded-full bg-white/25" />
        </div>
        <div className="flex shrink-0 items-center justify-between px-4 pb-2">
          <h2 className="font-serif text-lg tracking-wide text-gold">{title}</h2>
          <button onClick={onClose} className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-white/70 active:bg-white/10" aria-label="Close">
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
      className="flex min-h-[52px] w-full items-center justify-between gap-3 border-b border-white/5 py-2 text-left disabled:opacity-40"
    >
      <span>
        <span className="block text-[15px] text-white/90">{label}</span>
        {sub && <span className="block text-xs text-white/45">{sub}</span>}
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? 'bg-emerald' : 'bg-white/15'}`}>
        <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
      </span>
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange, disabled = false }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div className={`flex rounded-xl bg-white/5 p-1 ${disabled ? 'opacity-40' : ''}`}>
      {options.map((o) => (
        <button
          key={o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={`min-h-[44px] flex-1 rounded-lg px-2 text-sm font-semibold transition-colors ${value === o.value ? 'bg-gold text-black' : 'text-white/70'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
