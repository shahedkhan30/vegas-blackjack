import { fmtUsd } from '../engine/money';

/** Vegas chip colors: $25 green, $50 blue, $100 black, $250 pink, $500 purple, $1,000 gold. */
export const CHIP_COLORS: Record<number, { fill: string; edge: string; text: string }> = {
  100000: { fill: '#d9921a', edge: '#fff4d6', text: '#3b2300' },
  50000: { fill: '#6b21a8', edge: '#f3e8ff', text: '#ffffff' },
  25000: { fill: '#e2558f', edge: '#ffffff', text: '#ffffff' },
  10000: { fill: '#1b1b1b', edge: '#e9e4d6', text: '#ffffff' },
  5000: { fill: '#1d4ed8', edge: '#ffffff', text: '#ffffff' },
  2500: { fill: '#15803d', edge: '#ffffff', text: '#ffffff' },
};

const DENOMS = [100000, 50000, 25000, 10000, 5000, 2500];

export function chipLabel(cents: number): string {
  const d = cents / 100;
  return d >= 1000 ? `${d / 1000}K` : `${d}`;
}

export function Chip({ cents, size = 40 }: { cents: number; size?: number }) {
  const c = CHIP_COLORS[cents] ?? { fill: '#6b7280', edge: '#ffffff', text: '#ffffff' };
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden>
      <circle cx="20" cy="20" r="19" fill={c.fill} stroke="rgba(0,0,0,0.35)" strokeWidth="1" />
      <circle cx="20" cy="20" r="16.5" fill="none" stroke={c.edge} strokeWidth="4" strokeDasharray="5.2 5.2" />
      <circle cx="20" cy="20" r="12" fill={c.fill} stroke={c.edge} strokeOpacity="0.6" strokeWidth="1" />
      <text x="20" y="24" textAnchor="middle" fontSize={chipLabel(cents).length > 2 ? 9 : 11} fontWeight="800" fill={c.text} fontFamily="-apple-system, sans-serif">
        {chipLabel(cents)}
      </text>
    </svg>
  );
}

/** Decompose an amount into casino chips (odd short-stack cents become a gray marker chip). */
export function chipBreakdown(cents: number): number[] {
  const out: number[] = [];
  let left = cents;
  for (const d of DENOMS) {
    while (left >= d && out.length < 12) {
      out.push(d);
      left -= d;
    }
  }
  if (left > 0) out.push(-1);
  return out;
}

export function ChipStack({ cents, size = 34, label = true }: { cents: number; size?: number; label?: boolean }) {
  if (cents <= 0) return null;
  const chips = chipBreakdown(cents).slice(0, 8);
  const lift = Math.max(3, Math.round(size * 0.12));
  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: size, height: size + lift * (chips.length - 1) }}>
        {chips.map((d, i) => (
          <div key={i} className="absolute left-0 pop-in" style={{ bottom: i * lift, animationDelay: `${i * 25}ms` }}>
            {d > 0 ? (
              <Chip cents={d} size={size} />
            ) : (
              <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden>
                <circle cx="20" cy="20" r="19" fill="#9ca3af" stroke="#fff" strokeWidth="2" />
              </svg>
            )}
          </div>
        ))}
      </div>
      {label && <div className="mt-0.5 text-[11px] font-bold tabular text-gold-soft">{fmtUsd(cents)}</div>}
    </div>
  );
}
