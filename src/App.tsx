import { useEffect, useMemo, useRef, useState } from 'react';
import { sound } from './audio/soundEngine';
import { ActionBar } from './components/ActionBar';
import { BetControls, chipsOnFelt, maxAffordableBet, SettledBar } from './components/BetControls';
import { CheatSheetDrawer } from './components/CheatSheetDrawer';
import { LearnDrawer } from './components/LearnDrawer';
import { InsuranceModal } from './components/InsuranceModal';
import { ScorecardDrawer } from './components/ScorecardDrawer';
import { SettingsDrawer } from './components/SettingsDrawer';
import { Table, TOAST_MS } from './components/Table';
import { TopHud } from './components/TopHud';
import { availableMoves, roundActive, rulesOf } from './engine/gameReducer';
import { fmtUsd } from './engine/money';
import { BET_STEP_CENTS, MIN_BET_CENTS, STARTING_BANKROLL_CENTS } from './engine/rules';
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
    setToast(state.settings.proCountHud ? `Shuffled · last shoe's count ended at ${rc > 0 ? '+' : ''}${rc}` : 'Shuffled · one card burned');
  }, [state.shoeSummary]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), TOAST_MS);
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
  const clockMs = useShotClock(state.settings.shotClock && deciding, seq, !!state.coach?.blocked || sheet !== null, state.settings.shotClockSeconds, () =>
    dispatch({ type: 'SHOT_CLOCK_EXPIRED', seq: store.getState().seq }),
  );

  // The reducer has already settled the round while the dealer's cards are still flipping. Until the
  // reveal ends, the round is live as far as the player can see: no sheets (which would spoil the
  // result or unlock reset/rules early), no bet edits.
  const revealing = reveal.animating;
  const cheatDisabled = revealing || (state.settings.trainingMode === 'hard' && roundActive(state));
  const cardW = Math.round(Math.max(44, Math.min(68, vp.w * 0.16, vp.h * 0.084)));
  const clockTotalMs = state.settings.shotClockSeconds * 1000;
  const openSheet = (name: Exclude<SheetName, null>) => {
    if (!revealing) setSheet(name);
  };

  const resetBankroll = () => {
    if (!revealing && dispatch({ type: 'RESET_BANKROLL', entropy: cryptoEntropy() })) {
      setEditingBet(true);
      setSheet(null);
      setToast(`Bankroll reset to ${fmtUsd(STARTING_BANKROLL_CENTS)}.`);
    }
  };

  const bettingEditable = !revealing && state.phase === 'betting' && (editingBet || !state.round?.complete);

  let bottom: React.ReactNode;
  if (revealing) {
    // HIT and STAND stay where they were, dimmed, so nothing under the thumb moves while the dealer plays.
    bottom = <ActionBar avail={avail} onMove={() => {}} hint={null} clockMs={null} clockTotalMs={clockTotalMs} waiting />;
  } else if (state.phase === 'insurance') {
    bottom = <InsuranceModal state={state} onDecide={decideInsurance} clockMs={clockMs} clockTotalMs={clockTotalMs} />;
  } else if (state.phase === 'playing') {
    bottom = <ActionBar avail={avail} onMove={move} hint={hint} clockMs={clockMs} clockTotalMs={clockTotalMs} />;
  } else if (state.round?.complete && !editingBet) {
    bottom = <SettledBar state={state} onSetBet={setBet} onRebetDeal={deal} onChangeBet={() => setEditingBet(true)} onReset={resetBankroll} />;
  } else {
    bottom = <BetControls state={state} onSetBet={setBet} onDeal={deal} onReset={resetBankroll} />;
  }

  return (
    <div className="app-shell">
      {/* display: contents keeps the layout; inert keeps keyboard and screen readers out while a sheet is open. */}
      <div className="contents" inert={sheet !== null}>
      <TopHud
        state={state}
        displayCashCents={shownCash}
        cheatDisabled={cheatDisabled}
        sheetsLocked={revealing}
        onDrill={() => openSheet('drill')}
        onScore={() => openSheet('score')}
        onCheat={() => (cheatDisabled ? setToast('Cheat sheet opens between hands in Hard mode.') : openSheet('cheat'))}
        onSettings={() => openSheet('settings')}
      />
      <Table
        state={state}
        reveal={reveal}
        cardW={cardW}
        viewportW={vp.w}
        onDismissCoach={() => dispatch({ type: 'DISMISS_COACH' })}
        onBetTap={() => setBet(state.betCents > MIN_BET_CENTS ? Math.max(MIN_BET_CENTS, state.betCents - BET_STEP_CENTS) : 0)}
        bettingEditable={bettingEditable}
        chips={
          bettingEditable && chipsOnFelt(state.cashCents)
            ? { betCents: state.betCents, maxCents: maxAffordableBet(state.cashCents), size: vp.h <= 700 ? 44 : 50, onAdd: (c) => setBet(Math.min(maxAffordableBet(state.cashCents), state.betCents + c)) }
            : null
        }
        toast={toast}
      />
      {/* One fixed height for every state (bet, play, dealer's turn, result), so the felt never moves. */}
      <footer data-clock={state.settings.shotClock ? '' : undefined} className="foot relative flex shrink-0 flex-col justify-end px-4 pb-3 pt-1 short:pb-2">{bottom}</footer>
      </div>


      {sheet === 'settings' && (
        <SettingsDrawer
          state={state}
          revealing={revealing}
          onClose={() => setSheet(null)}
          onSettings={(patch) => dispatch({ type: 'UPDATE_SETTINGS', patch })}
          onRules={(rulesId) => !revealing && dispatch({ type: 'SET_RULES', rulesId })}
          onReset={resetBankroll}
        />
      )}
      {sheet === 'score' && <ScorecardDrawer state={state} onClose={() => setSheet(null)} onClearStats={() => dispatch({ type: 'CLEAR_STATS' })} />}
      {sheet === 'cheat' && <CheatSheetDrawer rules={rules} onClose={() => setSheet(null)} />}
      {sheet === 'drill' && (
        <LearnDrawer state={state} rules={rules} onClose={() => setSheet(null)} onResult={(correct, leakCents) => dispatch({ type: 'DRILL_RESULT', correct, leakCents })} />
      )}
    </div>
  );
}
