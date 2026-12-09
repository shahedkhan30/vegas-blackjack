# Vegas Blackjack Trainer

Mobile-browser-first blackjack trainer for iPhone Safari / Chrome over LAN. $10,000 bankroll, exact Vegas rules, House Coach feedback priced in dollars.

## Run

```bash
npm install
npm run dev          # 0.0.0.0:3421, prints the LAN URL + a QR code for your phone
npm test             # Vitest: strategy matrix, engine, bankroll lock, 10k-hand sims
npm run build
SIM_ROUNDS=2000000 npm test   # optional long-run house-edge convergence
```

Phone and Mac must be on the same Wi-Fi. Plain HTTP is fine (no HTTPS-only APIs).

## Layout

- `src/engine/` pure rules engine (no React/DOM): `types`, `shoe` (6 decks, CSPRNG-seeded xoshiro128** Fisher-Yates, 75% cut, Hi-Lo), `hand`, `rules` (presets, bet limits), `gameReducer` (single source of truth for money, peeks, splits, settlement, reset lock), `drill`, `money`.
- `src/strategy/` `basicStrategy` (verified 6-deck S17/H17 matrices + fallbacks), `evCalculator` (memoized infinite-deck DP, prices mistakes only), `feedbackEngine` (coach copy, leak tags, sharp plays, tilt).
- `src/storage/persistence.ts` versioned localStorage with validation and corrupt-state recovery.
- `src/ui/store.ts` synchronous store: each accepted action is reduced and saved before the next event.
- `src/components/` table, cards, chips, bet/action bars, insurance sheet, coach card, bottom sheets.

## Invariants

- Money is integer cents. Every round: `cashAfter - cashBefore === sum(hand nets) + insurance net` (asserted on every simulated round).
- Round actions carry `seq`; a second tap from the same render is rejected (idempotent transitions).
- Reset Bankroll only when `cash === 0 && wager on felt === 0 && phase === 'betting'`, enforced in the reducer.
- `0 < cash < $250` forces a single ALL-IN bet so a short stack never soft-locks.
