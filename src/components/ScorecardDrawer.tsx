import { useState } from 'react';
import { rulesOf } from '../engine/gameReducer';
import { fmtUsd } from '../engine/money';
import { LEAK_CATEGORIES, type GameState } from '../engine/types';
import { Sheet } from './Sheet';

/** Losses in whole dollars with a real minus sign, the way the coach and the header show them. */
const loss = (cents: number) => (cents > 0 ? `−${fmtUsd(Math.round(cents / 100) * 100)}` : '$0');
const signed = (cents: number) => {
  const d = Math.round(cents / 100) * 100;
  return d < 0 ? `−${fmtUsd(-d)}` : d > 0 ? `+${fmtUsd(d)}` : '$0';
};

export function ScorecardDrawer({ state, onClose, onClearStats }: { state: GameState; onClose: () => void; onClearStats: () => void }) {
  const st = state.stats;
  const [confirm, setConfirm] = useState(false);
  const acc = st.decisions ? Math.round((st.correct / st.decisions) * 1000) / 10 : null;
  const leaks = LEAK_CATEGORIES.map((c) => ({ c, ...st.leaks[c] })).filter((l) => l.count > 0).sort((a, b) => b.cents - a.cents);
  const maxLeak = Math.max(1, ...leaks.map((l) => l.cents));
  const houseCost = Math.round((st.totalWageredCents * rulesOf(state).houseEdgePct) / 100);
  const drillAcc = state.drill.attempts ? Math.round((state.drill.correct / state.drill.attempts) * 100) : null;

  return (
    <Sheet title="Scorecard" onClose={onClose} tall>
      <div className="grid grid-cols-2 gap-2">
        <Kpi label="Won or lost" value={signed(st.netCents)} tone={signed(st.netCents) === '$0' ? undefined : st.netCents > 0 ? 'good' : 'bad'} sub="all hands so far" />
        <Kpi label="Lost to mistakes" value={loss(st.mistakeTaxCents)} tone={st.mistakeTaxCents > 0 ? 'bad' : 'good'} sub="what wrong moves cost" />
        <Kpi label="Accuracy" value={acc === null ? '—' : `${acc}%`} tone={acc === null || acc >= 95 ? 'good' : 'bad'} sub={`${st.correct}/${st.decisions} decisions`} />
        <Kpi label="Rounds" value={String(st.roundsPlayed)} sub={`${st.handsPlayed} hands · ${fmtUsd(st.totalWageredCents)} wagered`} />
      </div>

      {/* Where the P&L came from: house edge + mistakes + luck = actual. */}
      <div className="mt-3 rounded-xl bg-white px-3 py-2 text-[13px] tabular">
        <PnlRow label="House edge" cents={-houseCost} />
        <PnlRow label="Your mistakes" cents={-st.mistakeTaxCents} />
        <PnlRow label="Luck" cents={st.netCents + houseCost + st.mistakeTaxCents} />
      </div>

      <h3 className="mb-2 mt-6 px-1 text-[15px] font-bold text-ink/50">Leak breakdown</h3>
      {leaks.length === 0 ? (
        <p className="text-sm text-ink/55">No leaks yet. Play some hands.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {leaks.map((l) => (
            <div key={l.c}>
              <div className="flex justify-between text-[13px]">
                <span className="text-ink/85">{l.c}</span>
                <span className="tabular text-rose-700">
                  {loss(l.cents)} <span className="text-ink/50">· {l.count}×</span>
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink/[0.06]">
                <div className="h-full rounded-full bg-rose-400/80" style={{ width: `${(l.cents / maxLeak) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-5 grid grid-cols-3 gap-2 text-center">
        <Mini label="Sharp plays" value={String(st.sharpPlays)} />
        <Mini label="Over shot clock" value={String(st.overTimeDecisions)} />
        <Mini label="Drill accuracy" value={drillAcc === null ? '—' : `${drillAcc}%`} />
      </div>
      {st.sixFiveTaxCents > 0 && (
        <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-[13px] text-rose-800">
          6:5 payouts cost you <b className="tabular">{fmtUsd(st.sixFiveTaxCents)}</b> vs a 3:2 table.
        </div>
      )}

      <h3 className="mb-2 mt-6 px-1 text-[15px] font-bold text-ink/50">Mistake replay</h3>
      {state.log.length === 0 ? (
        <p className="text-sm text-ink/55">Clean so far.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {state.log.map((m) => (
            <li key={m.id} className="rounded-lg bg-white px-3 py-2 text-[12.5px]">
              <div className="flex justify-between">
                <span className="font-semibold text-ink/90">
                  #{m.roundId} · {m.hand} vs {m.dealerUp}
                </span>
                {m.leakCents >= 50 && <span className="tabular text-rose-700">{loss(m.leakCents)}</span>}
              </div>
              <div className="text-ink/60">
                {m.chosen} → <span className="text-emerald-700">{m.optimal}</span> · {m.category}
              </div>
            </li>
          ))}
        </ul>
      )}

      <button
        onClick={() => {
          if (confirm) {
            onClearStats();
            setConfirm(false);
          } else setConfirm(true);
        }}
        className={`press mt-6 min-h-[48px] w-full rounded-full text-[14px] font-bold ${confirm ? 'bg-rose-600 text-white' : 'bg-white text-ink/65'}`}
      >
        {confirm ? 'Tap again to clear stats (bankroll unchanged)' : 'Clear stats'}
      </button>
    </Sheet>
  );
}

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-xl bg-white p-3">
      <div className="text-[12px] font-semibold text-ink/55">{label}</div>
      <div className={`mt-0.5 font-serif text-[22px] font-bold tabular ${tone === 'bad' ? 'text-rose-700' : tone === 'good' ? 'text-emerald-700' : 'text-ink'}`}>{value}</div>
      {sub && <div className="text-[11px] text-ink/50">{sub}</div>}
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white p-2">
      <div className="text-[17px] font-bold tabular text-ink">{value}</div>
      <div className="text-[10px] text-ink/55">{label}</div>
    </div>
  );
}

function PnlRow({ label, cents }: { label: string; cents: number }) {
  const whole = Math.round(cents / 100) * 100;
  return (
    <div className="flex justify-between py-0.5">
      <span className="text-ink/65">{label}</span>
      <span className={whole > 0 ? 'text-emerald-700' : whole < 0 ? 'text-rose-700' : 'text-ink/65'}>{signed(whole)}</span>
    </div>
  );
}
