import { activeWagerCents, canResetBankroll, roundActive } from '../engine/gameReducer';
import { fmtUsd } from '../engine/money';
import { RULESET_IDS, RULESETS } from '../engine/rules';
import type { GameState, RulesetId, Settings } from '../engine/types';
import { IconLock } from './Icons';
import { Segmented, Sheet, Toggle } from './Sheet';

interface Props {
  state: GameState;
  onClose: () => void;
  onSettings: (patch: Partial<Settings>) => void;
  onRules: (id: RulesetId) => void;
  onReset: () => void;
  /** Dealer reveal still running: the round is settled in state but not on screen yet. */
  revealing?: boolean;
}

export function SettingsDrawer({ state, onClose, onSettings, onRules, onReset, revealing = false }: Props) {
  const s = state.settings;
  const midHand = roundActive(state) || revealing;
  const resettable = canResetBankroll(state) && !revealing;
  const lockText = resettable
    ? 'Bankroll is $0. Reset is unlocked.'
    : midHand || activeWagerCents(state) > 0
      ? 'Locked: finish the current hand first.'
      : `Available only at $0 balance (you have ${fmtUsd(state.cashCents)}).`;

  return (
    <Sheet title="Settings" onClose={onClose}>
      <Section title="Training Mode">
        <Segmented
          value={s.trainingMode}
          onChange={(v) => onSettings({ trainingMode: v, peekStrategy: v === 'guided' ? s.peekStrategy : false })}
          options={[
            { value: 'hard', label: 'Hard (default)' },
            { value: 'guided', label: 'Guided warmup' },
          ]}
        />
        <p className="mt-1.5 text-xs text-white/45">
          {s.trainingMode === 'hard' ? 'No hints, no mid-hand cheat sheet. Coach speaks only after a mistake.' : 'Peek Strategy button and dealer bust % tags before you act.'}
        </p>
        {s.trainingMode === 'guided' && <Toggle label="Peek Strategy" sub="Ring the basic-strategy move before you act" checked={s.peekStrategy} onChange={(v) => onSettings({ peekStrategy: v })} />}
      </Section>

      <Section title="Table Rules">
        <div className="flex flex-col gap-1.5">
          {RULESET_IDS.map((id) => {
            const r = RULESETS[id];
            const on = state.rulesId === id;
            return (
              <button
                key={id}
                disabled={midHand}
                onClick={() => onRules(id)}
                className={`min-h-[52px] rounded-xl border px-3 py-2 text-left transition-colors disabled:opacity-40 ${on ? 'border-gold bg-gold/10' : 'border-white/10 bg-white/[0.03]'}`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-[15px] font-semibold ${on ? 'text-gold' : 'text-white/85'}`}>{r.name}</span>
                  <span className="text-xs tabular text-white/55">~{r.houseEdgePct.toFixed(2)}% edge</span>
                </div>
                <div className="text-xs text-white/45">6 decks · {r.short}</div>
              </button>
            );
          })}
          {midHand && <p className="text-xs text-white/45">Rules change between hands.</p>}
        </div>
      </Section>

      <Section title="House Coach">
        <Segmented
          value={s.coachTiming}
          onChange={(v) => onSettings({ coachTiming: v })}
          options={[
            { value: 'playThrough', label: 'Play Through' },
            { value: 'blockCorrect', label: 'Block & Correct' },
          ]}
        />
        <p className="mt-1.5 text-xs text-white/45">
          {s.coachTiming === 'playThrough' ? 'Your move executes; the coach card explains what it cost.' : 'A wrong move is stopped. Replay the right button before cards move.'}
        </p>
      </Section>

      <Section title="Table Feel">
        <Toggle label="Shot Clock (10s)" sub="Casino tempo. Pauses while you read the coach." checked={s.shotClock} onChange={(v) => onSettings({ shotClock: v })} />
        <Toggle label="True Felt: hide hand totals" sub="Count your own cards, like a real table" checked={s.hideTotals} onChange={(v) => onSettings({ hideTotals: v })} />
        <Toggle label="Pro Hi-Lo Count HUD" sub="Running/true count, Illustrious 18 flags" checked={s.proCountHud} onChange={(v) => onSettings({ proCountHud: v })} />
        <Toggle label="Sound" checked={s.sound} onChange={(v) => onSettings({ sound: v })} />
      </Section>

      <Section title="Bankroll">
        <button
          onClick={onReset}
          disabled={!resettable}
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-gold text-[15px] font-extrabold text-black disabled:bg-white/10 disabled:text-white/40"
        >
          {!resettable && <IconLock />}
          Reset Bankroll ($10,000)
        </button>
        <p className={`mt-1.5 text-center text-xs ${resettable ? 'text-emerald-300' : 'text-white/50'}`}>{lockText}</p>
        {state.stats.resets > 0 && <p className="mt-1 text-center text-[11px] text-white/35">Resets so far: {state.stats.resets}</p>}
      </Section>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-5">
      <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-white/40">{title}</h3>
      {children}
    </section>
  );
}
