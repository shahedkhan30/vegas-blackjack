import { insuranceOffer, rulesOf } from '../engine/gameReducer';
import { fmtUsd } from '../engine/money';
import { blackjackWinCents } from '../engine/rules';
import type { GameState } from '../engine/types';
import { ShotClockStrip } from './ActionBar';

interface Props {
  state: GameState;
  onDecide: (take: boolean) => void;
  clockMs: number | null;
  clockTotalMs: number;
}

/**
 * Thumb-zone sheet over the action bar. Hard Mode styles both choices identically
 * so you have to remember; Guided Mode labels the math.
 */
export function InsuranceModal({ state, onDecide, clockMs, clockTotalMs }: Props) {
  const hand = state.hands[0];
  const offer = insuranceOffer(state);
  const ins = offer.insuranceCents;
  const bjWin = blackjackWinCents(hand.betCents, rulesOf(state));
  const guided = state.settings.trainingMode === 'guided';
  const neutral = 'press min-h-[50px] short:min-h-[44px] rounded-full bg-white text-[15px] font-bold text-ink shadow-[inset_0_0_0_1px_#e2e2e2] disabled:opacity-35';
  const copy = offer.evenMoney
    ? `${fmtUsd(hand.betCents)} now, or play for ${fmtUsd(bjWin)}`
    : offer.playerNatural
      ? `Your blackjack pays ${fmtUsd(bjWin)} (6:5)`
      : 'Pays 2:1 if the dealer has blackjack';
  // Kept no taller than the action bar (clock folded into the top edge) so the player's hand stays in view on a 553px-tall screen.
  return (
    <div className="slide-up relative overflow-hidden rounded-[24px] bg-white px-3 pb-3 pt-2.5 shadow-[0_-6px_24px_rgba(0,0,0,0.1)]">
      {clockMs !== null && <ShotClockStrip ms={clockMs} total={clockTotalMs} />}
      <div className="mb-1.5 text-center">
        <div className="wide text-[17px] font-black leading-6 text-ink">{offer.evenMoney ? 'Even Money?' : 'Insurance?'}</div>
        <div className="text-[12.5px] leading-4 text-ink/60">{copy}</div>
      </div>
      <div className="grid grid-cols-2 gap-2">
          <button onClick={() => onDecide(false)} className={guided ? 'press min-h-[50px] short:min-h-[44px] rounded-full bg-ink px-1 text-[13px] font-bold leading-tight text-white' : neutral}>
            {guided ? (
              <>
                No insurance
                <span className="block text-[10.5px] font-semibold opacity-70">Best move</span>
              </>
            ) : (
              'Decline'
            )}
          </button>
          <button onClick={() => onDecide(true)} disabled={!offer.affordable} className={guided ? `${neutral} text-ink/60` : neutral}>
            {offer.evenMoney ? 'Even money' : `Insurance ${fmtUsd(ins)}`}
          </button>
      </div>
    </div>
  );
}
