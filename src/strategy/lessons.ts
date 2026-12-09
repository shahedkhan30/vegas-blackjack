import { cardValue, handTotal, isPair } from '../engine/hand';
import type { Card, PlayerMove, Rules } from '../engine/types';
import { recommendedMove } from './basicStrategy';

/**
 * "Learn the game": basic strategy as cheat codes a 10-year-old can follow.
 * Every line is a rule ("Always split 8s.") plus one "because" in plain words.
 */
export interface Lesson {
  rule: string;
  because: string;
}

export interface CheatCode extends Lesson {
  /** Optional tag shown before the rule. */
  tag?: 'Always' | 'Never';
}

export interface LessonSection {
  title: string;
  note?: string;
  codes: CheatCode[];
}

/** "a 7", "an 8", "an Ace". */
function upWord(up: Card): string {
  const v = cardValue(up.rank);
  if (v === 1) return 'an Ace';
  if (v === 10) return 'a 10';
  return v === 8 ? 'an 8' : `a ${v}`;
}

/** "Ace-7" for a two-card Ace hand, else "an Ace hand of 18". */
function aceHand(cards: readonly Card[], total: number): string {
  return cards.length === 2 ? `Ace-${total - 11}` : `an Ace hand of ${total}`;
}

/** The move the chart wants for a fresh two-card hand (drill spots and the first decision of a hand). */
export function bestMove(cards: readonly Card[], up: Card, rules: Rules): PlayerMove {
  return recommendedMove({ cards, up, rules, canDouble: cards.length === 2, canSplit: isPair(cards), canSurrender: rules.lateSurrender && cards.length === 2 });
}

/** Weak dealer cards for the "stand and let them bust" rule. */
const weak = (v: number) => v >= 2 && v <= 6;

/** The cheat code behind the right play for this hand against this dealer card. */
export function lessonFor(cards: readonly Card[], up: Card, rules: Rules): Lesson {
  const best = bestMove(cards, up, rules);
  const t = handTotal(cards);
  const v = cardValue(up.rank); // Ace = 1
  const dealer = upWord(up);

  if (best === 'surrender') {
    return {
      rule: `Give up (surrender) ${t.total} against ${dealer}.`,
      because: 'You lose this hand most of the time. Surrender gives you half your bet back.',
    };
  }

  if (isPair(cards)) {
    const p = cardValue(cards[0].rank);
    if (p === 1) return { rule: 'Always split Aces.', because: 'Two Aces make only 12. Split them and each Ace can catch a 10 for 21.' };
    if (p === 8) return { rule: 'Always split 8s.', because: '8 + 8 = 16, the worst hand. Split, and each 8 gets a fresh start.' };
    if (p === 10) return { rule: 'Never split 10s.', because: '20 already wins most of the time. Never break up a winner.' };
    if (p === 5) {
      return best === 'double'
        ? { rule: 'Never split 5s. Double them instead.', because: 'Two 5s make 10, a great start. One more card likely gives you 20.' }
        : { rule: 'Never split 5s. Just hit against a 10 or Ace.', because: 'Two 5s make 10. Play it like 10, and their card is too strong to bet more.' };
    }
    if (p === 9) {
      if (best === 'split') return { rule: 'Split 9s, except against a 7, 10 or Ace.', because: 'Two hands that start at 9 beat this dealer more often than one 18.' };
      return v === 7
        ? { rule: 'Stand on 9s against a 7.', because: "Their hidden card is probably a 10, so they have 17. Your 18 already wins." }
        : { rule: 'Stand on 9s against a 10 or Ace.', because: "18 is as good as it gets against their strong card. Don't make two weaker hands." };
    }
    if (best === 'split') {
      if (p === 4) return { rule: 'Split 4s only against a 5 or 6.', because: 'Those dealer cards bust the most, so two hands earn more than one.' };
      if (p === 6) return { rule: 'Split 6s against 2 through 6.', because: "12 is a weak hand, and the dealer's small card often busts. Two bets win more." };
      return { rule: `Split ${p}s against 2 through 7.`, because: "The dealer's card is weak, so two small hands win more than one." };
    }
    // A small pair the chart doesn't split falls through to its total (hit).
    if (best === 'hit') {
      return p === 4
        ? { rule: 'Just hit 4s, unless the dealer shows a 5 or 6.', because: '8 can\'t bust, so take a card.' }
        : { rule: `Don't split ${p}s against ${dealer}. Just hit.`, because: 'The dealer is strong. Splitting only puts more money on two weak hands.' };
    }
  }

  if (t.soft) {
    const name = aceHand(cards, t.total);
    if (best === 'double') {
      return { rule: `Double ${name} against ${dealer}.`, because: "One card can't bust you, and the dealer's small card often busts. Bet more while you're ahead." };
    }
    if (t.total >= 19) return { rule: cards.length === 2 ? 'Always stand on Ace-8 and Ace-9.' : 'Always stand on an Ace hand of 19 or more.', because: '19 and 20 win most hands. Keep them.' };
    if (t.total === 18) {
      return best === 'stand'
        ? { rule: `Stand on ${name} against ${dealer}.`, because: '18 beats or ties what this dealer will likely make.' }
        : { rule: `Hit ${name} against a 9, 10 or Ace.`, because: "18 loses to their likely 19 or 20, and one card can't bust you." };
    }
    return { rule: 'Never stand on an Ace hand of 17 or less.', because: "One card can't bust you, and 17 or less rarely wins." };
  }

  // Hard totals.
  const n = t.total;
  if (n >= 17) return { rule: 'Always stand on 17 or more.', because: 'Almost any card busts you.' };
  if (n <= 8) return { rule: 'Always hit 8 or less.', because: 'No card can bust you.' };
  if (n === 9) {
    return best === 'double'
      ? { rule: 'Double 9 against a 3, 4, 5 or 6.', because: 'Those dealer cards bust the most, and a 10 gives you 19.' }
      : { rule: 'Only double 9 against a 3, 4, 5 or 6. Here, just hit.', because: "Against this card, 9 isn't strong enough to risk more money." };
  }
  if (n === 10) {
    return best === 'double'
      ? { rule: 'Double 10 when the dealer shows 9 or less.', because: 'Lots of cards are worth 10. One more card likely gives you 20.' }
      : { rule: 'Just hit 10 against a 10 or Ace.', because: "Their card is as strong as yours. Don't bet more." };
  }
  if (n === 11) {
    return best === 'double'
      ? { rule: rules.hitSoft17 ? 'Always double 11.' : 'Double 11 against everything but an Ace.', because: 'Lots of cards are worth 10. One more card likely gives you 21.' }
      : { rule: 'Just hit 11 against an Ace.', because: "An Ace is the dealer's best card. Don't bet more into it." };
  }
  // 12 to 16.
  if (best === 'stand') {
    return n === 12
      ? { rule: 'Stand on 12 against a 4, 5 or 6.', because: 'Their hidden card is probably a 10, so they have 14 to 16 and must hit. Let them bust.' }
      : { rule: 'Stand on 13 to 16 when the dealer shows 2 to 6.', because: 'Those are weak cards. The dealer has to hit and busts a lot. Let them.' };
  }
  if (weak(v)) {
    return { rule: 'Hit 12 against a 2 or 3.', because: "Only a 10-card busts you, and a 2 or 3 isn't weak enough to wait." };
  }
  return { rule: 'Hit 12 to 16 when the dealer shows 7 or higher.', because: 'Their hidden card is probably a 10, so they already have 17 or more.' };
}

export function insuranceLesson(evenMoney: boolean): Lesson {
  return evenMoney
    ? { rule: 'Never take even money.', because: "It's insurance with a new name. Playing for the full 3 to 2 pays more over time." }
    : { rule: 'Never take insurance.', because: "It's a side bet the casino wins over time. Just play your hand." };
}

/** How the game works, in seven lines. */
export function basics(rules: Rules): Lesson[] {
  return [
    { rule: 'Beat the dealer without going over 21.', because: 'Go over 21 and you bust: you lose right away.' },
    { rule: 'Cards 2 to 10 count as their number.', because: 'J, Q and K count as 10. An Ace counts as 1 or 11, whichever helps you.' },
    { rule: 'You play first.', because: 'HIT takes another card. STAND keeps what you have.' },
    {
      rule: rules.hitSoft17 ? 'The dealer has no choices: hit until 17.' : 'The dealer has no choices: hit until 17, then stop.',
      because: rules.hitSoft17 ? 'At this table they also hit Ace-6 (a soft 17), then stop.' : 'At this table they stop on every 17, even Ace-6.',
    },
    { rule: 'Blackjack is an Ace plus a 10, J, Q or K.', because: 'It only counts on your first two cards. It pays 3 to 2: a $250 bet wins $375.' },
    {
      rule: 'Double, split, surrender.',
      because: `Double: twice the bet, exactly one more card. Split: two matching cards become two hands. ${
        rules.lateSurrender ? 'Surrender: give up and get half your bet back.' : 'This table has no surrender.'
      }`,
    },
    { rule: 'Why the casino wins.', because: "If you bust, you lose, even if the dealer busts later. Follow the cheat codes and the casino's edge drops to about half a percent." },
  ];
}

/** Every cheat code, grouped. Rules-aware: surrender and the dealer's soft 17 change a few lines. */
export function cheatCodes(rules: Rules): LessonSection[] {
  const big: CheatCode[] = [
    {
      rule: "Pretend the dealer's face-down card is a 10.",
      because: 'Almost 1 in 3 cards is a 10, J, Q or K. So a dealer 6 probably means 16, and a dealer 10 probably means 20.',
    },
  ];
  const always: CheatCode[] = [
    { tag: 'Always', rule: 'Split Aces and 8s.', because: 'Two Aces make 12 and two 8s make 16, both bad. Split, and each card gets a fresh start.' },
    { tag: 'Always', rule: 'Stand on 17 or more.', because: 'Almost any card busts you.' },
    { tag: 'Always', rule: 'Hit 8 or less.', because: 'No card can bust you.' },
    {
      rule: rules.hitSoft17 ? 'Double 11 every time. Double 10 when the dealer shows 9 or less.' : 'Double 10 or 11 when it beats the dealer’s card.',
      because: rules.hitSoft17
        ? 'Lots of cards are worth 10. One more card likely gives you 20 or 21.'
        : 'Lots of cards are worth 10, so one more card likely gives you 20 or 21. (An Ace counts as 11.)',
    },
    { rule: 'Dealer shows 2 to 6? Stand on 13 to 16.', because: 'Those are weak cards. The dealer has to hit and busts a lot. Let them.' },
    { rule: 'Stand on 12 only against a 4, 5 or 6.', because: 'Only a 10-card busts 12, so take a card against anything stronger.' },
    { rule: 'Dealer shows 7 or higher? Hit until you have 17.', because: 'Their hidden card is probably a 10, so they already have 17 or more.' },
    { rule: 'Double 9 only against a 3, 4, 5 or 6.', because: 'Those dealer cards bust the most, and a 10 gives you 19.' },
  ];
  if (rules.lateSurrender) {
    always.push({
      rule: rules.hitSoft17
        ? 'Give up 16 against a 9, 10 or Ace, 15 against a 10 or Ace, and 17 against an Ace.'
        : 'Give up 16 against a 9, 10 or Ace, and 15 against a 10.',
      because: 'You lose these most of the time. Surrender gives you half your bet back.',
    });
  }
  const ace: CheatCode[] = [
    { tag: 'Never', rule: 'Stand on an Ace hand of 17 or less.', because: "One card can't bust you, and 17 or less rarely wins." },
    { rule: 'Ace-7 (18): hit against a 9, 10 or Ace.', because: '18 loses to their likely 19 or 20.' },
    { rule: 'Double Ace-2 to Ace-7 against a 5 or 6.', because: "You can't bust, and the dealer is weak. Bet more while you're ahead." },
    rules.hitSoft17
      ? { rule: 'Stand on Ace-8 and Ace-9. One exception: double Ace-8 against a 6.', because: '19 and 20 win. This dealer hits soft 17, so a 6 busts even more.' }
      : { tag: 'Always', rule: 'Stand on Ace-8 and Ace-9.', because: '19 and 20 win. Keep them.' },
  ];
  const pairs: CheatCode[] = [
    { rule: 'Split 2s, 3s and 7s against 2 through 7.', because: 'Against a weak card, two hands win more than one.' },
    { rule: 'Split 6s against 2 through 6. Split 4s only against a 5 or 6.', because: 'Small pairs make bad hands, so only split them when the dealer is weak.' },
    { rule: 'Split 9s, but stand against a 7, 10 or Ace.', because: '18 already beats a dealer 7, and against a 10 or Ace two 9s do worse.' },
  ];
  const never: CheatCode[] = [
    { tag: 'Never', rule: 'Split 10s or 5s.', because: '10s make 20, a winner. 5s make 10, a great hand to double.' },
    { tag: 'Never', rule: 'Take insurance or even money.', because: "It's a side bet the casino wins over time." },
    { tag: 'Never', rule: 'Bet more to win back a loss.', because: "The cards don't remember. Bigger bets just lose faster." },
  ];
  return [
    { title: 'The big secret', codes: big },
    { title: 'Your total', codes: always },
    { title: 'Ace hands', note: 'An Ace that still counts as 11, like Ace-6 = 17. One card can never bust it.', codes: ace },
    { title: 'Pairs', codes: pairs },
    { title: 'Never', codes: never },
  ];
}
