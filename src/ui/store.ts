import { useSyncExternalStore } from 'react';
import { gameReducer } from '../engine/gameReducer';
import type { GameAction, GameState } from '../engine/types';
import { saveState, type KeyValueStore } from '../storage/persistence';

/**
 * Synchronous store: every accepted action is reduced and saved to localStorage
 * before the next event can run. A second tap from the same render carries a
 * stale seq and is rejected by the reducer, and a reload can never land on an
 * older state than what the player saw.
 */
export interface GameStore {
  getState(): GameState;
  dispatch(action: GameAction): boolean;
  subscribe(listener: () => void): () => void;
}

export function createGameStore(initial: GameState, storage: KeyValueStore | null): GameStore {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    dispatch(action) {
      const next = gameReducer(state, action);
      if (next === state) return false;
      state = next;
      saveState(storage, state);
      listeners.forEach((l) => l());
      return true;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function useGameState(store: GameStore): GameState {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

export function browserStorage(): KeyValueStore | null {
  try {
    const ls = window.localStorage;
    const probe = '__vbj_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return null;
  }
}
