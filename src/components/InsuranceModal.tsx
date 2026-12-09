import { isNatural } from '../engine/hand';
import { fmtUsd } from '../engine/money';
import type { GameState } from '../engine/types';

interface Props {
  state: GameState;
  onDecide: (take: boolean) => void;
}

/**
 * Thumb-zone sheet over the action bar. Hard Mode styles both choices identically
 * so you have to remember; Guided Mode labels the math.
 */
export function InsuranceModal({ state, onDecide }: Props) {
  const hand = state.hands[0];
  const evenMoney = isNatural(hand.cards);
  const ins = Math.floor(hand.betCents / 2);
  const affordable = evenMoney || state.cashCents >= ins;
  const guided = state.settings.trainingMode === 'guided';
  const neutral = 'min-h-[56px] rounded-xl bg-white/[0.09] text-[15px] font-extrabold tracking-wide text-white active:scale-[0.97] transition-transform disabled:opacity-35';
  return (
    <div className="slide-down rounded-2xl border border-gold/35 bg-[#0f1714] p-3 shadow-[0_-8px_30px_rgba(0,0,0,0.5)]">
      <div className="mb-2 text-center">
        <div className="font-serif text-[17px] text-gold">{evenMoney ? 'Even Money?' : 'Insurance?'}</div>
        <div className="text-[12px] text-white/60">
          Dealer shows an Ace.{' '}
          {evenMoney ? `Take ${fmtUsd(hand.betCents)} now, or play your blackjack for ${fmtUsd(Math.floor((hand.betCents * 3) / 2))}?` : `Insurance costs ${fmtUsd(ins)} and pays 2:1 if the dealer has blackjack.`}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => onDecide(false)} className={guided ? 'min-h-[56px] rounded-xl bg-gradient-to-b from-emerald-600 to-emerald-800 px-1 text-[12.5px] font-extrabold leading-tight text-white' : neutral}>
          {guided ? (
            <>
              NO INSURANCE
              <span className="block text-[10px] font-semibold opacity-80">(RECOMMENDED BY MATH)</span>
            </>
          ) : (
            'DECLINE'
          )}
        </button>
        <button onClick={() => onDecide(true)} disabled={!affordable} className={guided ? `${neutral} text-white/70` : neutral}>
          {evenMoney ? 'EVEN MONEY' : `INSURANCE (${fmtUsd(ins)})`}
          {!affordable && <span className="block text-[10px] font-semibold text-white/50">Need {fmtUsd(ins)}</span>}
        </button>
      </div>
    </div>
  );
}
