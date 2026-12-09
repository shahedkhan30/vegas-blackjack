import type { Cents } from './types';

/** $1,250 or $62.50 (cents shown only when non-zero). */
export function fmtUsd(cents: Cents, opts: { sign?: boolean; forceCents?: boolean } = {}): string {
  const neg = cents < 0;
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100);
  const rem = abs % 100;
  const body =
    rem === 0 && !opts.forceCents
      ? dollars.toLocaleString('en-US')
      : `${dollars.toLocaleString('en-US')}.${String(Math.round(rem)).padStart(2, '0')}`;
  const sign = neg ? '-' : opts.sign && cents > 0 ? '+' : '';
  return `${sign}$${body}`;
}

/** Compact: $10K, $1.5K, $950. */
export function fmtShort(cents: Cents): string {
  const d = Math.abs(cents) / 100;
  if (d >= 1000) {
    const k = d / 1000;
    const body = Number.isInteger(k) ? String(k) : k.toFixed(1).replace(/\.0$/, '');
    return `${cents < 0 ? '-' : ''}$${body}K`;
  }
  return fmtUsd(cents);
}
