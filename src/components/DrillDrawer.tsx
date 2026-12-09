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
  double: 'Double',
  split: 'Split',
  surrender: 'Surrender',
  insurance: 'Insurance',
  decline: 'Decline',
};

/** HIT and STAND keep their table colors in the drill, so the habit carries over. */
const CHOICE_STYLE: Partial<Record<DrillChoice, string>> = {
  hit: 'bg-casino-red text-white',
  stand: 'bg-ink text-white',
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
    if (result) resultRef.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'end' });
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
  const insuranceLabel = prompt === 'Even money?' ? 'Even money' : 'Insurance';

  return (
    <Sheet title="Tough hands" onClose={onClose} tall>
      <div className="mb-2 flex justify-between gap-2 whitespace-nowrap px-1 text-[12.5px] text-ink/55">
        <span className="truncate">{rules.name} · no money at risk</span>
        <span className="tabular">
          Run {session.right}/{session.tries} · All {state.drill.correct}/{state.drill.attempts}
        </span>
      </div>
      <div className="felt rounded-[24px] px-3 py-3">
        <div className="flex flex-col items-center">
          <div className="mb-1 text-[12px] font-semibold text-white/55">Dealer</div>
          <div className="flex">
            <PlayingCard key={`u${spot.id}`} card={spot.up} width={48} />
            <div style={{ marginLeft: -18 }}>
              <PlayingCard key={`h${spot.id}`} card={spot.up} width={48} faceDown />
            </div>
          </div>
          <div className="mb-1 mt-2 text-[12px] font-semibold text-white/55">You</div>
          <div className="flex">
            {spot.cards.map((c, i) => (
              <div key={`${spot.id}-${i}`} style={{ marginLeft: i ? -26 : 0 }}>
                <PlayingCard card={c} width={54} delayMs={i * 120} />
              </div>
            ))}
          </div>
          <div className="wide mt-2 text-[20px] font-black text-gold-soft">{prompt}</div>
        </div>
      </div>

      <div className={`mt-3 grid gap-2 ${choices.length === 4 || choices.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
        {choices.map((c) => (
          <button
            key={c}
            onClick={() => choose(c)}
            disabled={!!result}
            className={`press min-h-[56px] rounded-full text-[15px] font-black disabled:opacity-50 ${c === 'hit' || c === 'stand' ? 'wide' : ''} ${CHOICE_STYLE[c] ?? 'bg-white text-ink shadow-[inset_0_0_0_1px_#e2e2e2]'}`}
          >
            {c === 'insurance' ? insuranceLabel : LABEL[c]}
          </button>
        ))}
      </div>

      {result && (
        <div ref={resultRef} className={`pop-in mt-3 rounded-2xl p-3 ${result.correct ? 'bg-emerald-50 shadow-[inset_0_0_0_1px_rgba(4,120,87,0.25)]' : 'bg-white'}`}>
          {result.correct ? (
            <div className="text-[15px] font-bold text-emerald-700">
              Correct: {result.chosenLabel}{result.sharp ? ` · ${result.sharp.text.replace('Sharp play · ', '')}` : ''}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline gap-x-2 whitespace-nowrap">
                <span className="wide text-[17px] font-black text-ink max-[359px]:text-[15px]">{result.copy?.verdict}</span>
                {result.copy && costOf(result.copy.evLine) && <span className="tabular text-[14px] font-bold text-rose-700">−{costOf(result.copy.evLine)}</span>}
              </div>
              <div className="mt-0.5 text-[13px] text-ink/65">{result.copy?.anchor}</div>
            </>
          )}
          <button onClick={next} className="press wide mt-3 min-h-[56px] w-full rounded-full bg-felt text-[17px] font-black text-white">
            Next hand
          </button>
        </div>
      )}
    </Sheet>
  );
}
