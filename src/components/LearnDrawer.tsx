import { useEffect, useMemo, useRef, useState } from 'react';
import { costOf } from './CoachCard';
import { drillChoices, drillPrompt, generateDrillSpot, gradeDrill, type DrillChoice, type DrillSpot } from '../engine/drill';
import { isNatural } from '../engine/hand';
import { paysThreeToTwo } from '../engine/rules';
import { cryptoEntropy, xoshiro128ss } from '../engine/shoe';
import type { Evaluation } from '../strategy/feedbackEngine';
import { basics, cheatCodes, insuranceLesson, lessonFor, tableGuide, type CheatCode, type Lesson } from '../strategy/lessons';
import { TileSection } from './LearnTiles';
import type { GameState, Rules } from '../engine/types';
import { PlayingCard } from './PlayingCard';
import { Segmented, Sheet } from './Sheet';

const LABEL: Record<DrillChoice, string> = {
  hit: 'HIT',
  stand: 'STAND',
  double: 'Double',
  split: 'Split',
  surrender: 'Surrender',
  insurance: 'Insurance',
  decline: 'Decline',
};

/** HIT and STAND keep their table colors in practice, so the habit carries over. */
const CHOICE_STYLE: Partial<Record<DrillChoice, string>> = {
  hit: 'bg-casino-red text-white',
  stand: 'bg-ink text-white',
};

type Tab = 'basics' | 'codes' | 'practice';

/** HIT and STAND stay in caps like their buttons; other moves read as words ("Double"). */
const tableCase = (l: string) => (l === 'HIT' || l === 'STAND' ? l : l[0] + l.slice(1).toLowerCase());

/** "Because those are weak cards." The reason reads as the end of the rule's sentence. */
const because = (s: string) => (/^[A-Z]/.test(s) && !s.startsWith('Ace') ? s[0].toLowerCase() + s.slice(1) : s);

/** Learn the game: how it works, the cheat codes, then practice hands with no money at risk. */
export function LearnDrawer({ state, rules, onClose, onResult }: { state: GameState; rules: Rules; onClose: () => void; onResult: (correct: boolean, leakCents: number) => void }) {
  // New players start at the basics; anyone who has practiced goes straight back to practice.
  const [tab, setTab] = useState<Tab>(state.drill.attempts > 0 ? 'practice' : 'basics');
  return (
    <Sheet title="Learn the game" onClose={onClose} tall>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'basics', label: 'Basics' },
          { value: 'codes', label: 'Cheat codes' },
          { value: 'practice', label: 'Practice' },
        ]}
      />
      <div className="mt-3">
        {tab === 'basics' && <Basics rules={rules} onNext={() => setTab('codes')} />}
        {tab === 'codes' && <Codes rules={rules} onNext={() => setTab('practice')} />}
        {/* Practice stays mounted so the run count survives a look at the cheat codes. */}
        <div hidden={tab !== 'practice'}>
          <Practice state={state} rules={rules} onResult={onResult} active={tab === 'practice'} />
        </div>
      </div>
    </Sheet>
  );
}

function Basics({ rules, onNext }: { rules: Rules; onNext: () => void }) {
  return (
    <>
      <TileSection section={{ title: 'Basics', cols: 2, codes: basics(rules) }} />
      <TileSection section={tableGuide(rules)} />
      <NextButton onClick={onNext}>Next: cheat codes</NextButton>
    </>
  );
}

function Codes({ rules, onNext }: { rules: Rules; onNext: () => void }) {
  return (
    <>
      <TableBanner rules={rules} />
      {cheatCodes(rules).map((section) => (
        <TileSection key={section.title} section={section} />
      ))}
      <NextButton onClick={onNext}>Practice a hand</NextButton>
    </>
  );
}

/** Which table these cheat codes are for, in the felt's own words. */
function TableBanner({ rules }: { rules: Rules }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl bg-white px-3 py-2.5">
      <div className="min-w-0">
        <div className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-gold-ink">Your table</div>
        <div className="text-[15px] font-bold text-ink">{rules.name}</div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className={`wide rounded-full px-2.5 py-1 text-[10.5px] font-black ${rules.hitSoft17 ? 'bg-casino-red text-white' : 'bg-ink text-white'}`}>
          {rules.hitSoft17 ? 'HITS SOFT 17' : 'STANDS ON ALL 17s'}
        </span>
        <span className="wide rounded-full bg-[#d9d9d4] px-2.5 py-1 text-[10.5px] font-black text-ink">{rules.lateSurrender ? 'SURRENDER OK' : 'NO SURRENDER'}</span>
      </div>
    </div>
  );
}

/** One cheat code: the rule in bold, then "Because …". */
function CodeCard({ code, label }: { code: CheatCode | Lesson; label?: string }) {
  const tag = 'tag' in code ? code.tag : undefined;
  return (
    <div className="rounded-2xl bg-white p-3">
      {label && <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-gold-ink">{label}</div>}
      <div className="text-[15px] font-bold leading-snug text-ink">
        {tag && (
          <span className={`mr-1.5 inline-block rounded-full px-2 py-0.5 align-[1px] text-[11px] font-extrabold ${tag === 'Never' ? 'bg-casino-red text-white' : 'bg-felt text-white'}`}>
            {tag}
          </span>
        )}
        {code.rule}
      </div>
      <div className="mt-0.5 text-[13.5px] leading-snug text-ink/65">
        <span className="font-semibold text-ink/80">Because</span> {because(code.because)}
      </div>
    </div>
  );
}

function NextButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="press wide mt-1 min-h-[56px] w-full rounded-full bg-felt text-[16px] font-black text-white">
      {children}
    </button>
  );
}

/** Practice: one decision at a time on the hands people miss most. Isolated from the bankroll. */
function Practice({ state, rules, onResult, active }: { state: GameState; rules: Rules; onResult: (correct: boolean, leakCents: number) => void; active: boolean }) {
  const rng = useMemo(() => xoshiro128ss(cryptoEntropy()), []);
  const [n, setN] = useState(1);
  const [spot, setSpot] = useState<DrillSpot>(() => generateDrillSpot(rng, 1));
  const [result, setResult] = useState<Evaluation | null>(null);
  const [session, setSession] = useState({ tries: 0, right: 0 });
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result && active) resultRef.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'end' });
  }, [result, active]);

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
  const prompt = drillPrompt(spot, rules, state.settings.showTotals);
  // Name the bet the way the table and the coach do: Even Money on a 3:2 natural, else Insurance.
  const insuranceLabel = prompt === 'Even money?' ? 'Even money' : 'Insurance';
  const lesson: Lesson =
    spot.kind === 'insurance' ? insuranceLesson(isNatural(spot.cards) && paysThreeToTwo(rules)) : lessonFor(spot.cards, spot.up, rules);

  return (
    <>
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
        <div ref={resultRef} className="pop-in mt-3">
          <div className={`rounded-2xl p-3 ${result.correct ? 'bg-emerald-50 shadow-[inset_0_0_0_1px_rgba(4,120,87,0.25)]' : 'bg-rose-50 shadow-[inset_0_0_0_1px_rgba(190,18,60,0.2)]'}`}>
            {result.correct ? (
              <div className="text-[16px] font-bold text-emerald-700">
                Right! {tableCase(result.chosenLabel)}
                {result.chosenLabel !== result.optimalLabel && <span className="font-semibold"> · close call, either is fine</span>}
                {result.sharp ? <span className="font-semibold"> · {result.sharp.text.replace('Sharp play · ', '')}</span> : null}
              </div>
            ) : (
              <div className="flex flex-wrap items-baseline gap-x-2 whitespace-nowrap">
                <span className="wide text-[17px] font-black text-ink max-[359px]:text-[15px]">{result.copy?.verdict}</span>
                {result.copy && costOf(result.copy.evLine) && <span className="tabular text-[14px] font-bold text-rose-700">−{costOf(result.copy.evLine)}</span>}
              </div>
            )}
          </div>
          <div className="mt-2">
            <CodeCard code={lesson} label="Cheat code" />
          </div>
          <button onClick={next} className="press wide mt-3 min-h-[56px] w-full rounded-full bg-felt text-[17px] font-black text-white">
            Next hand
          </button>
        </div>
      )}
    </>
  );
}
