import { useContext } from 'react';
import { formatTime } from '../game/format';
import { useI18n } from '../i18n';
import { WorldEndContext } from './worldEnd';

/**
 * Why the game's actions are off, or null while the world runs: it has ended, the host paused it, or
 * a Blitz rests for the night, or the turn is running.
 * The host reads that he presses play himself.
 */
export function useFrozenReason(): string | null {
  const { t, language } = useI18n();
  const world = useContext(WorldEndContext);
  if (world.ended) {
    return t.worldEnd.frozen;
  }
  if (world.paused === true) {
    return world.host === true ? t.pausedBanner.frozenHost : t.pausedBanner.frozen;
  }
  if (world.restsUntil != null) {
    return t.restingBanner.title(formatTime(Date.parse(world.restsUntil), language));
  }
  if (world.turnRuns === true) {
    return t.turn.runsNow;
  }
  return null;
}
