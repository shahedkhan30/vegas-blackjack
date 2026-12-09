import { useEffect, useMemo, useRef, useState } from 'react';
import { drillChoices, generateDrillSpot, gradeDrill, type DrillChoice, type DrillSpot } from '../engine/drill';
import { describeHand, isNatural } from '../engine/hand';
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
  insurance: 'TAKE IT',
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
  const prompt =
    spot.kind === 'insurance' ? (isNatural(spot.cards) ? 'Even Money?' : 'Insurance?') : `${describeHand(spot.cards)} vs ${spot.up.rank === 1 ? 'A' : Math.min(10, spot.up.rank)}`;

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
            className="min-h-[52px] rounded-xl bg-white/[0.09] text-[14px] font-extrabold tracking-wide text-white transition-transform active:scale-[0.97] disabled:opacity-50"
          >
            {LABEL[c]}
          </button>
        ))}
      </div>

      {result && (
        <div ref={resultRef} className={`pop-in mt-3 rounded-xl border p-3 ${result.correct ? 'border-emerald-400/40 bg-emerald-500/10' : 'border-amber-400/40 bg-[#1a0f0c]'}`}>
          {result.correct ? (
            <div className="text-[14px] font-bold text-emerald-300">
              Correct: {result.optimalLabel}. {result.sharp ? result.sharp.text.replace('Sharp play: ', '') : 'Clean.'}
            </div>
          ) : (
            <>
              <div className="text-[13.5px] font-extrabold text-amber-300">{result.copy?.verdict}</div>
              <div className="mt-1 text-[12px] text-white/80">{result.copy?.anchor}</div>
              <div className="mt-1 text-[12px] font-bold text-rose-300">{result.copy?.evLine}</div>
              <span className="mt-1.5 inline-block rounded-full border border-amber-400/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">{result.category}</span>
            </>
          )}
          <button onClick={next} className="mt-3 min-h-[52px] w-full rounded-xl bg-gold text-[16px] font-extrabold text-black">
            NEXT HAND
          </button>
        </div>
      )}
    </Sheet>
  );
}
