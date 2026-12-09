import { activeWagerCents, canResetBankroll, roundActive } from '../engine/gameReducer';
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
      ? 'Finish the hand first.'
      : 'Unlocks when your bankroll hits $0.';

  return (
    <Sheet title="Settings" onClose={onClose}>
      <Section title="Mode">
        <Segmented
          value={s.trainingMode}
          onChange={(v) => onSettings({ trainingMode: v, peekStrategy: v === 'guided' ? s.peekStrategy : false })}
          options={[
            { value: 'hard', label: 'Hard' },
            { value: 'guided', label: 'Guided' },
          ]}
        />
        <Note>{s.trainingMode === 'hard' ? 'No hints. The coach speaks after a mistake.' : 'Hints and dealer bust odds before you act.'}</Note>
        {s.trainingMode === 'guided' && (
          <Group>
            <Toggle label="Show best move" checked={s.peekStrategy} onChange={(v) => onSettings({ peekStrategy: v })} />
          </Group>
        )}
      </Section>

      <Section title="Table">
        <Group>
          {RULESET_IDS.map((id) => {
            const r = RULESETS[id];
            const on = state.rulesId === id;
            return (
              <button
                key={id}
                disabled={midHand}
                onClick={() => onRules(id)}
                aria-pressed={on}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 border-b border-ink/[0.06] px-4 py-2 text-left last:border-b-0 disabled:opacity-40"
              >
                <span className="min-w-0">
                  <span className="block text-[16px] font-semibold text-ink">{r.name}</span>
                  <span className="block text-[12.5px] text-ink/50">{r.short}</span>
                </span>
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${on ? 'bg-felt text-white' : 'border-2 border-ink/20'}`}
                  aria-hidden
                >
                  {on && (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12l5 5 9-10" />
                    </svg>
                  )}
                </span>
              </button>
            );
          })}
        </Group>
        {midHand && <Note>Tables change between hands.</Note>}
      </Section>

      <Section title="Coach">
        <Segmented
          value={s.coachTiming}
          onChange={(v) => onSettings({ coachTiming: v })}
          options={[
            { value: 'playThrough', label: 'Play through' },
            { value: 'blockCorrect', label: 'Stop mistakes' },
          ]}
        />
        <Note>{s.coachTiming === 'playThrough' ? 'Your move goes through. The coach shows what it cost.' : 'A wrong move is stopped. Tap the right one.'}</Note>
      </Section>

      <Section title="Extras">
        <Group>
          <Toggle label="Shot clock" sub="10 seconds, like a busy table" checked={s.shotClock} onChange={(v) => onSettings({ shotClock: v })} />
          <Toggle label="Hand totals" sub="The number under your cards. Off: count them yourself" checked={s.showTotals} onChange={(v) => onSettings({ showTotals: v })} />
          <Toggle label="Hi-Lo count" sub="For card counters: the count and count per deck" checked={s.proCountHud} onChange={(v) => onSettings({ proCountHud: v })} />
          <Toggle label="Sound" checked={s.sound} onChange={(v) => onSettings({ sound: v })} />
        </Group>
      </Section>

      <Section title="Bankroll">
        <button
          onClick={onReset}
          disabled={!resettable}
          className="press wide flex min-h-[54px] w-full items-center justify-center gap-2 rounded-full bg-felt text-[16px] font-black text-white disabled:bg-ink/[0.07] disabled:text-ink/40"
        >
          {!resettable && <IconLock />}
          Reset bankroll
        </button>
        <p className={`mt-2 text-center text-[12.5px] ${resettable ? 'text-emerald-700' : 'text-ink/50'}`}>{lockText}</p>
        {state.stats.resets > 0 && <p className="mt-1 text-center text-[12px] text-ink/40">Resets so far: {state.stats.resets}</p>}
      </Section>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <h3 className="mb-2 px-1 text-[15px] font-bold text-ink/50">{title}</h3>
      {children}
    </section>
  );
}

/** iOS-style grouped list: one white card, rows split by hairlines. */
function Group({ children }: { children: React.ReactNode }) {
  return <div className="overflow-hidden rounded-2xl bg-white">{children}</div>;
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="mb-2 mt-2 px-1 text-[13px] text-ink/55">{children}</p>;
}
