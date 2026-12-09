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
  /** The little felt picture on the lesson's tile. */
  pic?: Pic;
  /** Spans the whole row instead of one column. */
  wide?: boolean;
  /** Pick-your-table tiles: the table this trainer is set to. */
  current?: boolean;
}

export interface CheatCode extends Lesson {
  /** Optional tag shown before the rule. */
  tag?: 'Always' | 'Never';
}

export type Tone = 'red' | 'ink' | 'gold' | 'blue' | 'grey' | 'felt';
export interface PicPill {
  label: string;
  tone: Tone;
}

/**
 * A tile picture, drawn on a small piece of felt. Cards are written like 'K♠'; '' leaves a gap between
 * two groups; a label ending in '?' is a face-down card ('10?' prints the guess on its back).
 */
export interface Pic {
  cards?: string[];
  /** One line under each card ("10", "1 or 11"). */
  labels?: string[];
  /** "= 19" after the cards, with an optional word under it. */
  eq?: string;
  eqSub?: string;
  /** A big gold number or phrase ("17+", "8 or less"). */
  big?: string;
  /** DEALER shows | YOU have. */
  vs?: [string, string];
  pills?: PicPill[];
  /** Felt print, like the gold lettering on a real table. */
  print?: string;
  /** Lines of felt print with a check or a cross ("BLACKJACK PAYS 6 TO 5" ✗). */
  lines?: { text: string; ok: boolean }[];
  /** Red cross in the corner: a "never" picture. */
  no?: boolean;
  /** A stack of chips with an arrow up (betting more). */
  chips?: boolean;
}

export interface LessonSection {
  title: string;
  /** Short label on the section's colored chip ("Always"); the title is used when it's missing. */
  label?: string;
  tone?: Tone;
  /** One line beside the chip. */
  sub?: string;
  note?: string;
  /** Tiles per row. */
  cols?: 1 | 2 | 3;
  codes: CheatCode[];
}

/** The move pills, in the table's button colors. */
const PILL: Record<PlayerMove, PicPill> = {
  hit: { label: 'HIT', tone: 'red' },
  stand: { label: 'STAND', tone: 'ink' },
  double: { label: 'DOUBLE', tone: 'gold' },
  split: { label: 'SPLIT', tone: 'blue' },
  surrender: { label: 'SURRENDER', tone: 'grey' },
};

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

/** How the game works, in seven tiles. */
export function basics(rules: Rules): Lesson[] {
  const threeTwo = rules.blackjackPays.num * 2 === rules.blackjackPays.den * 3;
  return [
    { rule: 'Get closer to 21 than the dealer.', because: 'Go over 21 and you bust. You lose right away.', pic: { cards: ['K♠', '9♥'], eq: '19' } },
    {
      rule: 'Count every card.',
      because: 'Numbers count as shown. J, Q and K are 10. An Ace is 1 or 11, whichever helps.',
      pic: { cards: ['7♣', 'Q♦', 'A♠'], labels: ['7', '10', '1 or 11'] },
    },
    { rule: 'You play first.', because: 'HIT takes a card. STAND keeps what you have.', pic: { pills: [PILL.hit, PILL.stand] } },
    rules.hitSoft17
      ? {
          rule: 'The dealer has no choices.',
          because: 'They hit until 17. At this table they also hit Ace-6 (a soft 17).',
          pic: { cards: ['A♠', '6♥'], pills: [{ label: 'SOFT 17 · HITS', tone: 'red' }] },
        }
      : {
          rule: 'The dealer has no choices.',
          because: 'They hit until 17, then stop. At this table they stop on every 17, even Ace-6.',
          pic: { cards: ['A♠', '6♥'], pills: [{ label: 'SOFT 17 · STOPS', tone: 'ink' }] },
        },
    {
      rule: 'Ace + a 10-card = Blackjack.',
      because: threeTwo ? 'Only on your first two cards. It pays 3 to 2: a $250 bet wins $375.' : 'Only on your first two cards. This table pays just 6 to 5.',
      pic: { cards: ['A♠', 'K♥'], pills: [{ label: threeTwo ? 'PAYS 3 TO 2' : 'PAYS 6 TO 5', tone: 'gold' }] },
    },
    {
      rule: 'Three bonus moves.',
      because: `Double: 2× bet, one card. Split: a pair becomes two hands. ${rules.lateSurrender ? 'Surrender: give up, get half back.' : 'This table has no surrender.'}`,
      pic: {
        pills: [
          { label: 'DOUBLE ×2', tone: 'gold' },
          PILL.split,
          ...(rules.lateSurrender ? [PILL.surrender] : []),
        ],
      },
    },
    {
      rule: 'Why the casino wins.',
      because: "You bust first, so you lose first, even if the dealer busts later. Follow the cheat codes and the casino's edge drops to about half a percent.",
      pic: { cards: ['10♠', '6♦', '8♣'], pills: [{ label: '24 · BUST', tone: 'red' }] },
      wide: true,
    },
  ];
}

/**
 * Which Vegas table to sit at. Wynn and Encore 6-deck shoes (Wizard of Vegas survey): the high-limit
 * game ($500, sometimes $100 when slow) stands on all 17s with surrender; the main-floor game ($100)
 * hits soft 17, also with surrender. Their double-deck games hit soft 17 and have no surrender.
 */
export function tableGuide(rules: Rules): LessonSection {
  return {
    title: 'Pick your table',
    label: 'Pick your table',
    tone: 'gold',
    sub: 'Wynn and Encore',
    note: 'Rules can change. The felt and the sign at each table have the final word.',
    cols: 2,
    codes: [
      {
        rule: 'High-limit room: the best game.',
        because: 'The dealer stops on every 17, and you can surrender. Often $500 a hand.',
        pic: { print: 'DEALER STANDS\nON ALL 17s', pills: [{ label: 'SURRENDER OK', tone: 'grey' }] },
        current: rules.id === 'highLimit',
      },
      {
        rule: 'Main floor shoe: next best.',
        because: 'The dealer also hits Ace-6, which costs you a little. Surrender is still on. Often $100 a hand.',
        pic: { print: 'DEALER HITS\nSOFT 17', pills: [{ label: 'SURRENDER OK', tone: 'grey' }] },
        current: rules.id === 'mainFloor',
      },
      {
        rule: 'Read the felt before you sit.',
        because: '3 to 2 pays $150 on a $100 blackjack. 6 to 5 pays only $120. Walk away from 6 to 5.',
        pic: {
          print: 'BLACKJACK',
          lines: [
            { text: 'PAYS 3 TO 2', ok: true },
            { text: 'PAYS 6 TO 5', ok: false },
          ],
        },
        wide: true,
      },
      {
        rule: 'Play the 6-deck shoe.',
        because: "That's the game this trainer deals. The double-deck tables hit soft 17 and don't let you surrender.",
        pic: { cards: ['?', '?', '?'], print: '6-DECK SHOE' },
        wide: true,
      },
    ],
  };
}

/** Every cheat code, grouped. Rules-aware: surrender and the dealer's soft 17 change a few lines. */
export function cheatCodes(rules: Rules): LessonSection[] {
  // Hits-soft-17 tables with surrender give up a few more hands against an Ace (two 8s, 15, 17).
  const aceGiveUps = rules.hitSoft17 && rules.lateSurrender;
  const big: CheatCode[] = [
    {
      rule: "Pretend the dealer's face-down card is a 10.",
      because: 'Almost 1 in 3 cards is a 10, J, Q or K. So a dealer 6 probably means 16. Every rule below starts here.',
      pic: { cards: ['6♥', '10?'], eq: '16', eqSub: 'probably' },
      wide: true,
    },
  ];
  const always: CheatCode[] = [
    {
      tag: 'Always',
      rule: 'Split Aces and 8s.',
      because: aceGiveUps
        ? 'Two Aces make 12 and two 8s make 16, both bad. One exception here: give up two 8s against an Ace.'
        : 'Two Aces make 12 and two 8s make 16, both bad. Two fresh starts are better.',
      pic: { cards: ['A♠', 'A♥', '', '8♣', '8♦'], pills: [PILL.split] },
    },
    {
      tag: 'Always',
      rule: 'Stand on 17 or more.',
      because: aceGiveUps ? 'Almost any card busts you. One exception here: give up 17 against an Ace.' : 'Almost any card busts you.',
      pic: { big: '17+', pills: [PILL.stand] },
    },
    { tag: 'Always', rule: 'Hit 8 or less.', because: 'No card can bust you.', pic: { big: '8 or less', pills: [PILL.hit] } },
    {
      rule: rules.hitSoft17 ? 'Double 11 every time. Double 10 when the dealer shows 9 or less.' : 'Double 10 or 11 when it beats the dealer’s card.',
      because: rules.hitSoft17
        ? 'Lots of cards are worth 10. One more card likely gives you 20 or 21.'
        : 'Lots of cards are worth 10, so one more card likely gives you 20 or 21. (An Ace counts as 11.)',
      pic: { big: '10 · 11', pills: [PILL.double] },
    },
  ];
  const middle: CheatCode[] = [
    {
      rule: 'Dealer shows 2 to 6? Stand on 13 to 16.',
      because: 'Those are weak cards. The dealer has to hit and busts a lot. Let them.',
      pic: { vs: ['2–6', '13–16'], pills: [PILL.stand] },
    },
    {
      rule: 'Dealer shows 7 or higher? Hit until you have 17.',
      because: 'Their hidden card is probably a 10, so they already have 17 or more.',
      pic: { vs: ['7–A', '12–16'], pills: [PILL.hit] },
    },
    { rule: 'Stand on 12 only against a 4, 5 or 6.', because: 'Only a 10-card busts 12, so take a card against anything stronger.', pic: { vs: ['4–6', '12'], pills: [PILL.stand] } },
    { rule: 'Double 9 only against a 3, 4, 5 or 6.', because: 'Those dealer cards bust the most, and a 10 gives you 19.', pic: { vs: ['3–6', '9'], pills: [PILL.double] } },
  ];
  const giveUp: CheatCode[] = [];
  if (rules.lateSurrender) {
    const half = 'You lose it most of the time. Half your bet back beats losing all of it.';
    giveUp.push(
      { rule: 'Give up 16 against a 9, 10 or Ace.', because: half, pic: { vs: ['9·10·A', '16'], pills: [PILL.surrender] } },
      rules.hitSoft17
        ? { rule: 'Give up 15 against a 10 or Ace.', because: half, pic: { vs: ['10·A', '15'], pills: [PILL.surrender] } }
        : { rule: 'Give up 15 against a 10.', because: half, pic: { vs: ['10', '15'], pills: [PILL.surrender] } },
    );
    if (aceGiveUps) {
      giveUp.push(
        { rule: 'Give up 17 against an Ace.', because: 'This dealer hits soft 17, so an Ace is extra strong.', pic: { vs: ['A', '17'], pills: [PILL.surrender] } },
        { rule: 'Give up two 8s against an Ace.', because: 'The one time you don’t split 8s. An Ace is too strong here.', pic: { cards: ['8♣', '8♦'], pills: [PILL.surrender] } },
      );
    }
    giveUp.push({
      rule: 'How to surrender.',
      because: 'Only with your first two cards, before you hit. Say “surrender” and the dealer takes half your bet.',
      pic: { print: 'FIRST TWO\nCARDS ONLY', pills: [{ label: '½ BACK', tone: 'grey' }] },
      wide: true,
    });
  }
  const ace: CheatCode[] = [
    { tag: 'Never', rule: 'Stand on an Ace hand of 17 or less.', because: "One card can't bust you, and 17 or less rarely wins.", pic: { cards: ['A♠', '6♥'], pills: [PILL.hit] } },
    { rule: 'Ace-7 (18): hit against a 9, 10 or Ace.', because: '18 loses to their likely 19 or 20.', pic: { vs: ['9·10·A', 'A-7'], pills: [PILL.hit] } },
    { rule: 'Double Ace-2 to Ace-7 against a 5 or 6.', because: "You can't bust, and the dealer is weak. Bet more while you're ahead.", pic: { vs: ['5–6', 'A2–A7'], pills: [PILL.double] } },
    rules.hitSoft17
      ? {
          rule: 'Stand on Ace-8 and Ace-9. One exception: double Ace-8 against a 6.',
          because: '19 and 20 win. This dealer hits soft 17, so a 6 busts even more.',
          pic: { cards: ['A♠', '8♥', '', 'A♣', '9♦'], pills: [PILL.stand] },
        }
      : { tag: 'Always', rule: 'Stand on Ace-8 and Ace-9.', because: '19 and 20 win. Keep them.', pic: { cards: ['A♠', '8♥', '', 'A♣', '9♦'], pills: [PILL.stand] } },
  ];
  const pairs: CheatCode[] = [
    { rule: 'Split 2s, 3s and 7s against 2 through 7.', because: 'Against a weak card, two hands win more than one.', pic: { vs: ['2–7', '2·3·7'], pills: [PILL.split] } },
    {
      rule: 'Split 6s against 2 through 6. Split 4s only against a 5 or 6.',
      because: 'Small pairs make bad hands, so only split them when the dealer is weak.',
      pic: { vs: ['2–6', '6s'], pills: [PILL.split] },
    },
    {
      rule: 'Split 9s, but stand against a 7, 10 or Ace.',
      because: '18 already beats a dealer 7, and against a 10 or Ace two 9s do worse.',
      pic: { cards: ['9♠', '9♥'], print: 'STAND VS 7 · 10 · A', pills: [PILL.split] },
      wide: true,
    },
  ];
  const never: CheatCode[] = [
    { tag: 'Never', rule: 'Split 10s or 5s.', because: '20 already wins. Two 5s make 10: double it.', pic: { cards: ['10♠', '10♥'], no: true } },
    { tag: 'Never', rule: 'Take insurance or even money.', because: 'A side bet the casino wins.', pic: { print: 'INSURANCE\nPAYS 2 TO 1', no: true } },
    { tag: 'Never', rule: 'Bet more to win back a loss.', because: "Cards don't remember.", pic: { chips: true, no: true } },
  ];
  const sections: LessonSection[] = [
    { title: 'The big secret', cols: 1, codes: big },
    { title: 'Always', label: 'Always', tone: 'felt', sub: 'No matter what the dealer shows', cols: 2, codes: always },
    { title: '12 to 16', label: '12 to 16', tone: 'ink', sub: "Look at the dealer's card first", cols: 2, codes: middle },
  ];
  if (giveUp.length) sections.push({ title: 'Give up', label: 'Surrender', tone: 'grey', sub: 'Half your bet back', cols: 2, codes: giveUp });
  sections.push(
    { title: 'Ace hands', label: 'Ace hands', tone: 'gold', sub: 'An Ace that still counts as 11', note: 'Like Ace-6 = 17. One card can never bust it.', cols: 2, codes: ace },
    { title: 'Pairs', label: 'Pairs', tone: 'blue', sub: 'Two of the same card', cols: 2, codes: pairs },
    { title: 'Never', label: 'Never', tone: 'red', sub: 'Three traps', cols: 3, codes: never },
  );
  return sections;
}
