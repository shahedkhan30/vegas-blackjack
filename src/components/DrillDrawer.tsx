import { useEffect, useMemo, useRef, useState } from 'react';
import { costOf } from './CoachCard';
import { drillChoices, drillPrompt, generateDrillSpot, gradeDrill, type DrillChoice, type DrillSpot } from '../engine/drill';
import { cryptoEntropy, xoshiro128ss } from '../engine/shoe';
import type { Evaluation } from '../strategy/feedbackEngine';
import type { GameState, Rules } from '../engine/types';
import { PlayingCard } from './PlayingCard';
import { Sheet } from './Sheet';

const LABEL: Record<DrillChoice, string> = {
  hit: 'HIT',
  stand: 'STAND',
  double: 'DOUBLE',
  split: 'SPLIT',
  surrender: 'SURRENDER',
  insurance: 'INSURANCE',
  decline: 'DECLINE',
};

/** Tough Hands Drill: isolated from the $10K bankroll. */
export function DrillDrawer({ state, rules, onClose, onResult }: { state: GameState; rules: Rules; onClose: () => void; onResult: (correct: boolean, leakCents: number) => void }) {
  const rng = useMemo(() => xoshiro128ss(cryptoEntropy()), []);
  const [n, setN] = useState(1);
  const [spot, setSpot] = useState<DrillSpot>(() => generateDrillSpot(rng, 1));
  const [result, setResult] = useState<Evaluation | null>(null);
  const [session, setSession] = useState({ tries: 0, right: 0 });
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [result]);

  const choose = (c: DrillChoice) => {
    if (result) return;
    const ev = gradeDrill(spot, c, rules);
    setResult(ev);
    setSession((s) => ({ tries: s.tries + 1, right: s.right + (ev.correct ? 1 : 0) }));
    onResult(ev.correct, ev.leakCents);
  };
  const next = () => {
    const id = n + 1;
    setN(id);
    setSpot(generateDrillSpot(rng, id));
    setResult(null);
  };
  const choices = drillChoices(spot, rules);
  const prompt = drillPrompt(spot, rules, state.settings.hideTotals);
  // Name the bet the way the table and the coach do: Even Money on a 3:2 natural, else Insurance.
  const insuranceLabel = prompt === 'Even Money?' ? 'EVEN MONEY' : 'INSURANCE';

  return (
    <Sheet title="Tough Hands Drill" onClose={onClose} tall>
      <div className="mb-2 flex justify-between gap-2 whitespace-nowrap text-[11px] text-white/50">
        <span className="truncate">{rules.name} · bankroll untouched</span>
        <span className="tabular">
          Run {session.right}/{session.tries} · All {state.drill.correct}/{state.drill.attempts}
        </span>
      </div>
      <div className="felt rounded-2xl border border-gold/25 px-3 py-2.5">
        <div className="flex flex-col items-center">
          <div className="mb-1 text-[10px] uppercase tracking-[0.2em] text-white/40">Dealer</div>
          <div className="flex">
            <PlayingCard key={`u${spot.id}`} card={spot.up} width={48} />
            <div style={{ marginLeft: -18 }}>
              <PlayingCard key={`h${spot.id}`} card={spot.up} width={48} faceDown />
            </div>
          </div>
          <div className="mb-1 mt-2 text-[10px] uppercase tracking-[0.2em] text-white/40">You</div>
          <div className="flex">
            {spot.cards.map((c, i) => (
              <div key={`${spot.id}-${i}`} style={{ marginLeft: i ? -26 : 0 }}>
                <PlayingCard card={c} width={54} delayMs={i * 120} />
              </div>
            ))}
          </div>
          <div className="mt-2 font-serif text-[18px] text-gold">{prompt}</div>
        </div>
      </div>

      <div className={`mt-2.5 grid gap-1.5 ${choices.length === 4 || choices.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
        {choices.map((c) => (
          <button
            key={c}
            onClick={() => choose(c)}
            disabled={!!result}
            className="press min-h-[52px] rounded-xl bg-white/[0.09] text-[14px] font-extrabold tracking-wide text-white disabled:opacity-50"
          >
            {c === 'insurance' ? insuranceLabel : LABEL[c]}
          </button>
        ))}
      </div>

      {result && (
        <div ref={resultRef} className={`pop-in mt-3 rounded-xl border p-3 ${result.correct ? 'border-emerald-400/40 bg-emerald-500/10' : 'border-amber-400/40 bg-[#1a0f0c]'}`}>
          {result.correct ? (
            <div className="text-[14px] font-bold text-emerald-300">
              Correct: {result.chosenLabel}{result.sharp ? ` · ${result.sharp.text.replace('Sharp play · ', '')}` : ''}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline gap-x-2 whitespace-nowrap">
                <span className="text-[15px] font-extrabold text-amber-300 max-[359px]:text-[14px]">{result.copy?.verdict}</span>
                {result.copy && costOf(result.copy.evLine) && <span className="tabular text-[13px] font-bold text-rose-300">−{costOf(result.copy.evLine)}</span>}
              </div>
              <div className="mt-0.5 text-[12.5px] text-white/75">{result.copy?.anchor}</div>
            </>
          )}
          <button onClick={next} className="press mt-3 min-h-[52px] w-full rounded-xl bg-gold text-[16px] font-extrabold text-black">
            NEXT HAND
          </button>
        </div>
      )}
    </Sheet>
  );
}
