import { useSyncExternalStore } from 'react';
import { currentGameTick, currentTick, subscribeToTicks, turnClock, type TurnClock } from './serverTime';

/*
 * The clocks of serverTime.ts for components. In a file of their own because the service worker
 * reaches serverTime.ts, and React doesn't run there.
 */

/**
 * The server time, re-rendering the component once per second – on the full second, so all
 * countdowns and resource counters on screen change together.
 */
export function useServerNow(): number {
  // useSyncExternalStore connects React to a value that lives outside React (here: the ticker).
  // React subscribes on mount, unsubscribes on unmount and re-renders when currentTick() changes.
  return useSyncExternalStore(subscribeToTicks, currentTick);
}

/** Like turnClock(), for components. */
export function useTurnClock(): TurnClock | null {
  return useSyncExternalStore(subscribeToTicks, turnClock);
}

/** Like useServerNow(), in game time: what resources, countdowns and movements are shown at. */
export function useGameNow(): number {
  // the snapshot is the game's time, so a world that stands still doesn't render every second
  return useSyncExternalStore(subscribeToTicks, currentGameTick);
}
