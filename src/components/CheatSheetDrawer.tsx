import { useState } from 'react';
import type { Rules } from '../engine/types';
import { tablesFor, UPCARD_COLUMNS, type Code } from '../strategy/basicStrategy';
import { Segmented, Sheet } from './Sheet';

const STYLE: Record<string, string> = {
  H: 'bg-white text-ink shadow-[inset_0_0_0_1px_#d4d4d4]',
  S: 'bg-amber-400 text-black',
  D: 'bg-emerald-500 text-black',
  P: 'bg-sky-500 text-black',
  R: 'bg-rose-500 text-ink',
};

/** Display code: rules-aware (no surrender at the table shows the fallback). */
function display(code: Code, rules: Rules): { text: string; cls: string } {
  let c: string = code;
  if (!rules.lateSurrender) c = code === 'Rh' ? 'H' : code === 'Rs' ? 'S' : code === 'Rp' ? 'P' : code;
  if (c === 'Ph') c = rules.doubleAfterSplit ? 'P' : 'H';
  const key = c[0];
  const text = c === 'Dh' ? 'D' : c === 'Ds' ? 'Ds' : c === 'Rh' ? 'R' : c === 'Rs' ? 'Rs' : c === 'Rp' ? 'Rp' : c;
  return { text, cls: STYLE[key] };
}

export function CheatSheetDrawer({ rules, onClose }: { rules: Rules; onClose: () => void }) {
  const [tab, setTab] = useState<'chart' | 'signals' | 'tables'>('chart');
  const t = tablesFor(rules.hitSoft17);
  const hardRows: [string, Code[]][] = [
    ['5-8', t.hard[8]],
    ...[9, 10, 11, 12, 13, 14, 15, 16].map((n) => [String(n), t.hard[n]] as [string, Code[]]),
    ['17+', t.hard[17]],
  ];
  const softRows: [string, Code[]][] = [13, 14, 15, 16, 17, 18, 19].map((n) => [`A,${n - 11}`, t.soft[n]]);
  softRows.push(['A,9+', Array(10).fill('S') as Code[]]);
  const pairRows: [string, Code[]][] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 1].map((v) => [v === 1 ? 'A,A' : v === 10 ? '10,10' : `${v},${v}`, t.pairs[v]]);

  return (
    <Sheet title="Cheat sheet" onClose={onClose} tall>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'chart', label: 'Strategy' },
          { value: 'signals', label: 'Signals' },
          { value: 'tables', label: 'Pick a table' },
        ]}
      />
      {tab === 'chart' && (
        <div className="mt-3">
          <div className="mb-2 text-center text-[11px] text-ink/55">
            {rules.name} · {rules.short}
          </div>
          <Grid title="Hard" rows={hardRows} rules={rules} />
          <Grid title="Soft" rows={softRows} rules={rules} />
          <Grid title="Pairs" rows={pairRows} rules={rules} />
          <div className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10.5px] text-ink/65">
            <Legend cls={STYLE.H} t="H" label="Hit" />
            <Legend cls={STYLE.S} t="S" label="Stand" />
            <Legend cls={STYLE.D} t="D" label="Double else hit" />
            <Legend cls={STYLE.D} t="Ds" label="Double else stand" />
            <Legend cls={STYLE.P} t="P" label="Split" />
            {rules.lateSurrender && <Legend cls={STYLE.R} t="R" label="Surrender else hit" />}
            {rules.hitSoft17 && rules.lateSurrender && <Legend cls={STYLE.R} t="Rs" label="Surrender else stand" />}
          </div>
          <p className="mt-3 text-center text-[11px] text-ink/55">Skip insurance and even money (unless you count cards). Always split A,A and 8,8. Never split 10s or 5s.</p>
        </div>
      )}
      {tab === 'signals' && (
        <ul className="mt-3 flex flex-col gap-2 text-[13.5px]">
          {[
            ['Hit', 'Tap the felt behind your cards with a finger.'],
            ['Stand', 'Wave your hand flat, palm down, over your cards.'],
            ['Double', 'Place a matching stack beside your bet, then hold up one finger.'],
            ['Split', 'Place a matching stack beside your bet, then make a V with two fingers.'],
            ['Surrender', 'Say "surrender" clearly and draw a line behind your bet. Say it before any other move.'],
            ['Insurance', 'Dealer asks first. Say "no insurance" or wave it off. Decline it unless the count is high.'],
          ].map(([a, b]) => (
            <li key={a} className="rounded-xl bg-white p-3">
              <div className="font-bold text-gold-ink">{a}</div>
              <div className="text-ink/70">{b}</div>
            </li>
          ))}
          <li className="text-center text-[11px] text-ink/55">Hand signals keep the cameras happy: dealers act on the signal, not your words.</li>
        </ul>
      )}
      {tab === 'tables' && (
        <ol className="mt-3 flex flex-col gap-2 text-[13.5px]">
          {[
            ['Read the felt: 3 TO 2 only.', '6:5 adds ~1.4% edge: $75 lost on every $250 blackjack. Walk away.'],
            ['Dealer stands on all 17s.', 'Hitting soft 17 adds ~0.2%. High-limit rooms usually stand.'],
            ['Late surrender offered.', 'Worth ~0.07%. Ask the dealer before buying in.'],
            ['Double after split allowed.', 'Standard at $250+ tables; confirm it.'],
            ['Shoe game, not a shuffling machine.', 'Continuous shufflers speed the game up, so you lose more per hour.'],
            ['Bankroll check.', '$10K = 40 min bets. Keep 2x your bet in reserve so you can always double or split.'],
            ['Flat bet after losses.', 'Raising after a loss is tilt, not strategy.'],
          ].map(([a, b], i) => (
            <li key={a} className="rounded-xl bg-white p-3">
              <div className="font-bold text-ink">
                <span className="mr-1.5 text-gold-ink">{i + 1}.</span>
                {a}
              </div>
              <div className="text-ink/65">{b}</div>
            </li>
          ))}
        </ol>
      )}
    </Sheet>
  );
}

function Grid({ title, rows, rules }: { title: string; rows: [string, Code[]][]; rules: Rules }) {
  return (
    <div className="mb-3">
      <div className="mb-1 text-[13px] font-bold text-ink/60">{title}</div>
      <div className="grid gap-[2px]" style={{ gridTemplateColumns: '38px repeat(10, minmax(0, 1fr))' }}>
        <div />
        {UPCARD_COLUMNS.map((u) => (
          <div key={u} className="text-center text-[10px] font-bold text-ink/60">
            {u}
          </div>
        ))}
        {rows.map(([label, codes]) => (
          <Row key={label} label={label} codes={codes} rules={rules} />
        ))}
      </div>
    </div>
  );
}

function Row({ label, codes, rules }: { label: string; codes: Code[]; rules: Rules }) {
  return (
    <>
      <div className="flex items-center text-[11px] font-bold text-ink/80">{label}</div>
      {codes.map((code, i) => {
        const d = display(code, rules);
        return (
          <div key={i} className={`flex h-[22px] items-center justify-center rounded-[3px] text-[10px] font-extrabold ${d.cls}`}>
            {d.text}
          </div>
        );
      })}
    </>
  );
}

function Legend({ cls, t, label }: { cls: string; t: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`inline-flex h-4 min-w-[18px] items-center justify-center rounded-[3px] px-0.5 text-[9px] font-extrabold ${cls}`}>{t}</span>
      {label}
    </span>
  );
}
