/** Pure layout math for the player zone, kept out of React so it can be unit-tested. */

export const PLAYER_ZONE_PADDING = 48; // the felt's mx-3 plus the player zone's px-3, on both sides
export const SLOT_GAP = 4; // gap-1 between split boxes
export const SLOT_INNER_PAD = 8; // px-1 on each side of a split box

export interface HandsLayout {
  /** Width available for all boxes. */
  avail: number;
  /** Width of one split box (the whole zone for a single hand). */
  slotW: number;
  /** Card width. */
  cardW: number;
  cardH: number;
}

export function handsLayout(viewportW: number, handCount: number, baseCardW: number): HandsLayout {
  const avail = Math.max(0, Math.min(430, viewportW) - PLAYER_ZONE_PADDING);
  const multi = handCount > 1;
  const slotW = multi ? Math.floor((avail - (handCount - 1) * SLOT_GAP) / handCount) : avail;
  const cardW = multi ? Math.min(Math.round(baseCardW * 0.74), slotW - SLOT_INNER_PAD, 46) : baseCardW;
  return { avail, slotW, cardW, cardH: Math.round(cardW * 1.4) };
}

/** Horizontal step between overlapping cards so an n-card hand stays inside its box. */
export function cardOffset(layout: HandsLayout, cardCount: number, multi: boolean): number {
  if (cardCount <= 1) return 0;
  const w = layout.cardW;
  const maxOffset = multi ? Math.round(w * 0.36) : Math.round(w * 0.55);
  return Math.max(0, Math.min(maxOffset, Math.floor((layout.slotW - SLOT_INNER_PAD - w) / (cardCount - 1))));
}

/** Total width of a fanned hand. */
export function fanWidth(layout: HandsLayout, cardCount: number, multi: boolean): number {
  return layout.cardW + Math.max(0, cardCount - 1) * cardOffset(layout, cardCount, multi);
}

/** Dealers eyeball the shoe in half decks: 4.5 -> "4½". */
export function halfDeckLabel(cardsLeft: number): string {
  const half = Math.round(cardsLeft / 26);
  const whole = Math.floor(half / 2);
  return half % 2 ? `${whole || ''}½` : String(whole);
}
