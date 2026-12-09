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
  const neutral = 'min-h-[50px] rounded-xl bg-white/[0.09] text-[15px] font-extrabold tracking-wide text-white active:scale-[0.97] transition-transform disabled:opacity-35';
  const copy = offer.evenMoney
    ? `Take ${fmtUsd(hand.betCents)} now, or play your blackjack for ${fmtUsd(bjWin)}?`
    : offer.playerNatural
      ? `Blackjack pays ${fmtUsd(bjWin)} here (6:5). Insurance costs ${fmtUsd(ins)}, pays 2:1.`
      : `Insurance costs ${fmtUsd(ins)} and pays 2:1 if the dealer has blackjack.`;
  // Kept no taller than the action bar (clock folded into the top edge) so the player's hand stays in view on a 553px-tall screen.
  return (
    <div className="slide-down relative overflow-hidden rounded-2xl border border-gold/35 bg-[#0f1714] px-2.5 pb-2.5 pt-2 shadow-[0_-8px_30px_rgba(0,0,0,0.5)]">
      {clockMs !== null && <ShotClockStrip ms={clockMs} total={clockTotalMs} />}
      <div className="mb-1.5 text-center">
        <div className="font-serif text-[15px] leading-5 text-gold">{offer.evenMoney ? 'Even Money?' : 'Insurance?'}</div>
        <div className="text-[11.5px] leading-[15px] text-white/60">{copy}</div>
      </div>
      <div className="grid grid-cols-2 gap-2">
          <button onClick={() => onDecide(false)} className={guided ? 'min-h-[50px] rounded-xl bg-gradient-to-b from-emerald-600 to-emerald-800 px-1 text-[12.5px] font-extrabold leading-tight text-white' : neutral}>
            {guided ? (
              <>
                NO INSURANCE
                <span className="block text-[10px] font-semibold opacity-80">(RECOMMENDED BY MATH)</span>
              </>
            ) : (
              'DECLINE'
            )}
          </button>
          <button onClick={() => onDecide(true)} disabled={!offer.affordable} className={guided ? `${neutral} text-white/70` : neutral}>
            {offer.evenMoney ? 'EVEN MONEY' : `INSURANCE (${fmtUsd(ins)})`}
          </button>
      </div>
    </div>
  );
}
