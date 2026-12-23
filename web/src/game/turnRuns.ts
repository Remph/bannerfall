import { useSyncExternalStore } from 'react';

/**
 * Whether the turn is running right now (02-game-rules §35.2): from the server's TURN_RUNS until
 * everything has been loaded again after it. The game's buttons are off meanwhile, because the server
 * takes no orders and what is on screen is about to change.
 */
let runs = false;
const listeners = new Set<() => void>();

export function doesTurnRun(): boolean {
  return runs;
}

export function setTurnRuns(next: boolean): void {
  if (next !== runs) {
    runs = next;
    [...listeners].forEach((listener) => listener());
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTurnRuns(): boolean {
  return useSyncExternalStore(subscribe, doesTurnRun);
}
