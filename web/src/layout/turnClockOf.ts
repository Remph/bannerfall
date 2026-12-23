import type { World } from '../api/queries/world';
import { TURN_MS, type TurnClock } from '../game/serverTime';

/** The game's clock as GET /api/world has it; null before the opening and in every other world. */
export function turnClockOf(world: World | undefined): TurnClock | null {
  const turn = world?.turn ?? null;
  if (world === undefined || turn === null || turn.gameNow === null || world.startedAt === null) {
    return null;
  }
  const nowMs = Date.parse(turn.gameNow);
  // A world that ended with a turn stands at that turn's end; its number stays the last one.
  const turnsOver = Math.round((nowMs - Date.parse(world.startedAt)) / TURN_MS);
  const overWithTurn = world.phase === 'ENDED' && turnsOver === turn.number;
  return { number: turn.number, startMs: overWithTurn ? nowMs - TURN_MS : nowMs, nowMs };
}
