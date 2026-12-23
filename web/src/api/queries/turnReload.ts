import type { QueryClient } from '@tanstack/react-query';
import { setTurnRuns } from '../../game/turnRuns';
import { worldQueryKey } from './world';

/** The turn each cache was last loaded for. */
const loadedFor = new WeakMap<QueryClient, number>();

/** The first answer of the page: what is in the cache belongs to this turn. */
export function cacheHoldsTurn(queryClient: QueryClient, turn: number): void {
  if (!loadedFor.has(queryClient)) {
    loadedFor.set(queryClient, turn);
  }
}

/**
 * A turn has run and `turn` is the one to plan now: everything is loaded again, once, whether
 * TURN_DONE said so or only GET /api/world (a phone that slept, a lost connection; the world itself is
 * fresh then). The game's buttons come back when it is all there.
 */
export async function reloadForTurn(queryClient: QueryClient, turn: number, worldIsFresh = false): Promise<void> {
  if (loadedFor.get(queryClient) === turn) {
    return;
  }
  loadedFor.set(queryClient, turn);
  await reloadEverything(queryClient, worldIsFresh);
}

/** The same without a new turn: the world ended in the turn, or its end was never told. */
export async function reloadEverything(queryClient: QueryClient, worldIsFresh = false): Promise<void> {
  setTurnRuns(true);
  try {
    await queryClient.invalidateQueries({
      predicate: (query) => !(worldIsFresh && query.queryKey.length === 1 && query.queryKey[0] === worldQueryKey[0]),
    });
  } finally {
    setTurnRuns(false);
  }
}
