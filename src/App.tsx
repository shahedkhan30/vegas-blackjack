import { useEffect, useMemo, useRef, useState } from 'react';
import { sound } from './audio/soundEngine';
import { ActionBar } from './components/ActionBar';
import { BetControls, SettledBar } from './components/BetControls';
import { CheatSheetDrawer } from './components/CheatSheetDrawer';
import { DrillDrawer } from './components/DrillDrawer';
import { InsuranceModal } from './components/InsuranceModal';
import { ScorecardDrawer } from './components/ScorecardDrawer';
import { SettingsDrawer } from './components/SettingsDrawer';
import { Table } from './components/Table';
import { TopHud } from './components/TopHud';
import { availableMoves, roundActive, rulesOf } from './engine/gameReducer';
import { cryptoEntropy } from './engine/shoe';
import type { GameState, PlayerMove } from './engine/types';
import { recommendedMove } from './strategy/basicStrategy';
import { loadState } from './storage/persistence';
import { useDealerReveal, useShotClock, useViewport } from './ui/hooks';
import { browserStorage, createGameStore, useGameState } from './ui/store';

type SheetName = 'score' | 'cheat' | 'settings' | 'drill' | null;

const playerCardCount = (s: GameState) => s.hands.reduce((a, h) => a + h.cards.length, 0);

export default function App() {
  const boot = useMemo(() => {
    const storage = browserStorage();
    const { state, status } = loadState(storage, cryptoEntropy());
    return { store: createGameStore(state, storage), status, persistent: storage !== null };
  }, []);
  const store = boot.store;
  const state = useGameState(store);
  const dispatch = store.dispatch;
  const rules = rulesOf(state);
  const vp = useViewport();
  const reveal = useDealerReveal(state);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [editingBet, setEditingBet] = useState(false);
  const [toast, setToast] = useState<string | null>(
    boot.status === 'recovered'
      ? 'Saved table was unreadable, so a fresh $10,000 table started.'
      : !boot.persistent
        ? 'Private mode: progress will not survive a reload.'
        : null,
  );

  // ---- Audio: iOS needs the context unlocked inside a gesture ----
  useEffect(() => {
    sound.muted = !state.settings.sound;
  }, [state.settings.sound]);
  useEffect(() => {
    const unlock = () => sound.unlock();
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('touchstart', unlock, true);
    return () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('touchstart', unlock, true);
    };
  }, []);

  const prev = useRef(state);
  useEffect(() => {
    const p = prev.current;
    prev.current = state;
    if (p === state) return;
    if ((state.round?.id ?? 0) !== (p.round?.id ?? 0) || playerCardCount(state) > playerCardCount(p)) sound.play('card');
    if (state.coach && state.coach.id !== p.coach?.id) sound.play('warn');
    if (state.sharp && state.sharp.id !== p.sharp?.id) sound.play('sharp');
    if (state.phase === 'betting' && state.betCents !== p.betCents && state.betCents > p.betCents) sound.play('chip');
  }, [state]);

  const revealSig = `${reveal.shownCount}|${reveal.holeShown}`;
  const firstReveal = useRef(true);
  useEffect(() => {
    if (firstReveal.current) {
      firstReveal.current = false;
      return;
    }
    if (reveal.holeShown || reveal.shownCount > 2) sound.play('flip');
  }, [revealSig]); // eslint-disable-line react-hooks/exhaustive-deps

  const chimed = useRef(state.round?.id ?? 0);
  useEffect(() => {
    const r = state.round;
    if (r?.complete && !reveal.animating && r.id !== chimed.current) {
      chimed.current = r.id;
      if (r.netCents > 0) sound.play('win');
    }
  }, [state.round, reveal.animating]);

  // Bankroll display waits for the dealer reveal so the payout lands with the cards.
  const [shownCash, setShownCash] = useState(state.cashCents);
  useEffect(() => {
    if (!reveal.animating) setShownCash(state.cashCents);
  }, [state.cashCents, reveal.animating]);

  useEffect(() => {
    if (!state.shoeSummary) return;
    const rc = state.shoeSummary.finalRunningCount;
    setToast(state.settings.proCountHud ? `Cut card: new shoe. Last shoe ended at RC ${rc > 0 ? '+' : ''}${rc}.` : 'Cut card reached: fresh 6-deck shoe.');
  }, [state.shoeSummary]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // ---- Actions (round actions echo the rendered seq: a double tap is a no-op) ----
  const seq = state.seq;
  const deal = () => {
    if (dispatch({ type: 'DEAL', seq, entropy: cryptoEntropy() })) setEditingBet(false);
  };
  const move = (m: PlayerMove) => dispatch({ type: 'MOVE', seq, move: m });
  const decideInsurance = (take: boolean) => dispatch({ type: 'INSURANCE', seq, take });
  const setBet = (betCents: number) => dispatch({ type: 'SET_BET', betCents });

  const avail = availableMoves(state);
  const active = state.hands[state.activeHand];
  const hint: PlayerMove | null =
    state.phase === 'playing' && state.settings.trainingMode === 'guided' && state.settings.peekStrategy && active && !reveal.animating
      ? recommendedMove({ cards: active.cards, up: state.dealer[0], rules, canDouble: avail.double.ok, canSplit: avail.split.ok, canSurrender: avail.surrender.ok })
      : null;

  const deciding = (state.phase === 'playing' || state.phase === 'insurance') && !reveal.animating;
  const clockMs = useShotClock(state.settings.shotClock && deciding, seq, !!state.coach || sheet !== null, state.settings.shotClockSeconds, () =>
    dispatch({ type: 'SHOT_CLOCK_EXPIRED', seq: store.getState().seq }),
  );

  // The reducer has already settled the round while the dealer's cards are still flipping. Until the
  // reveal ends, the round is live as far as the player can see: no sheets (which would spoil the
  // result or unlock reset/rules early), no bet edits.
  const revealing = reveal.animating;
  const cheatDisabled = revealing || (state.settings.trainingMode === 'hard' && roundActive(state));
  const cardW = Math.round(Math.max(44, Math.min(68, vp.w * 0.16, vp.h * 0.088)));
  const clockTotalMs = state.settings.shotClockSeconds * 1000;
  const openSheet = (name: Exclude<SheetName, null>) => {
    if (!revealing) setSheet(name);
  };

  let bottom: React.ReactNode;
  if (revealing) {
    bottom = <div className="flex h-[56px] items-center justify-center text-[12px] font-bold uppercase tracking-[0.24em] text-white/45">Dealer's turn…</div>;
  } else if (state.phase === 'insurance') {
    bottom = <InsuranceModal state={state} onDecide={decideInsurance} clockMs={clockMs} clockTotalMs={clockTotalMs} />;
  } else if (state.phase === 'playing') {
    bottom = <ActionBar avail={avail} onMove={move} hint={hint} clockMs={clockMs} clockTotalMs={clockTotalMs} />;
  } else if (state.round?.complete && !editingBet) {
    bottom = <SettledBar state={state} onSetBet={setBet} onRebetDeal={deal} onChangeBet={() => setEditingBet(true)} onOpenSettings={() => openSheet('settings')} />;
  } else {
    bottom = <BetControls state={state} onSetBet={setBet} onDeal={deal} onOpenSettings={() => setSheet('settings')} />;
  }

  return (
    <div className="app-shell">
      <TopHud
        state={state}
        displayCashCents={shownCash}
        cheatDisabled={cheatDisabled}
        sheetsLocked={revealing}
        onSound={() => dispatch({ type: 'UPDATE_SETTINGS', patch: { sound: !state.settings.sound } })}
        onScore={() => openSheet('score')}
        onCheat={() => !cheatDisabled && openSheet('cheat')}
        onSettings={() => openSheet('settings')}
      />
      <Table
        state={state}
        reveal={reveal}
        cardW={cardW}
        viewportW={vp.w}
        onDismissCoach={() => dispatch({ type: 'DISMISS_COACH' })}
        onBetTap={() => setBet(Math.max(0, state.betCents - 5000))}
        onOpenDrill={() => openSheet('drill')}
        bettingEditable={!revealing && state.phase === 'betting' && (editingBet || !state.round?.complete)}
      />
      <footer className="obsidian relative flex shrink-0 flex-col justify-end border-t border-gold/20 px-3 pb-2 pt-2">{bottom}</footer>

      {toast && (
        <div className="pointer-events-none absolute inset-x-0 top-14 z-50 flex justify-center px-4">
          <div className="pop-in rounded-full border border-gold/40 bg-black/85 px-3 py-1.5 text-center text-[12px] text-gold-soft shadow-lg">{toast}</div>
        </div>
      )}

      {sheet === 'settings' && (
        <SettingsDrawer
          state={state}
          revealing={revealing}
          onClose={() => setSheet(null)}
          onSettings={(patch) => dispatch({ type: 'UPDATE_SETTINGS', patch })}
          onRules={(rulesId) => !revealing && dispatch({ type: 'SET_RULES', rulesId })}
          onReset={() => {
            if (!revealing && dispatch({ type: 'RESET_BANKROLL', entropy: cryptoEntropy() })) {
              setEditingBet(true);
              setSheet(null);
              setToast('Bankroll reset to $10,000.');
            }
          }}
        />
      )}
      {sheet === 'score' && <ScorecardDrawer state={state} onClose={() => setSheet(null)} onClearStats={() => dispatch({ type: 'CLEAR_STATS' })} />}
      {sheet === 'cheat' && <CheatSheetDrawer rules={rules} onClose={() => setSheet(null)} />}
      {sheet === 'drill' && (
        <DrillDrawer state={state} rules={rules} onClose={() => setSheet(null)} onResult={(correct, leakCents) => dispatch({ type: 'DRILL_RESULT', correct, leakCents })} />
      )}
    </div>
  );
}
