import type { Turn, TurnInfo } from '../../api/queries/turn';

/** From here on the time left is red, and words beside it say so. */
export const ALMOST_UP_SECONDS = 30;

/** By the day the strip says when the turn runs; it counts down only once that is near. */
const COUNTED_SECONDS = 3600;

/** The page's clock runs a little behind the server's: a new turn of four minutes must not say 4:01. */
const CLOCK_SLACK_SECONDS = 0.5;

export type TimerState =
  | { kind: 'stopped' }
  /** Nobody the turn waits for is connected. */
  | { kind: 'waits' }
  | { kind: 'left'; seconds: number; almostUp: boolean }
  | { kind: 'at'; atMs: number };

/** What the timer of the turn says at `nowMs` (real time). */
export function timerState(turn: TurnInfo, nowMs: number): TimerState {
  if (turn.stopped) {
    return { kind: 'stopped' };
  }
  if (turn.deadline === null) {
    return { kind: 'waits' };
  }
  const atMs = Date.parse(turn.deadline);
  const seconds = Math.max(0, Math.ceil((atMs - nowMs) / 1000 - CLOCK_SLACK_SECONDS));
  return turn.pace === 'DAILY' && seconds >= COUNTED_SECONDS
    ? { kind: 'at', atMs }
    : { kind: 'left', seconds, almostUp: seconds <= ALMOST_UP_SECONDS };
}

export type WaitingFor =
  /** The player has no village: the others decide. */
  | { kind: 'watching' }
  | { kind: 'away' }
  /** Nobody else is in the round, or everybody else is away. */
  | { kind: 'alone' }
  | { kind: 'onlyYou' }
  | { kind: 'planning'; names: string[] }
  | { kind: 'nobody' };

/** Whom the turn still waits for, as the player sees it. */
export function waitingFor(turn: Turn, playerId: number): WaitingFor {
  const others = turn.players.filter((player) => player.id !== playerId);
  const planning = others.filter((player) => player.state === 'PLANNING').map((player) => player.name);
  if (turn.me === 'AWAY') {
    return { kind: 'away' };
  }
  if (planning.length === 0) {
    if (turn.me === null) {
      return { kind: 'watching' };
    }
    if (turn.me === 'READY') {
      return { kind: 'nobody' };
    }
    return others.some((player) => player.state === 'READY') ? { kind: 'onlyYou' } : { kind: 'alone' };
  }
  return { kind: 'planning', names: planning };
}

/**
 * Whether the names of who is still planning fit where they go: one short one on a phone, whose strip
 * must not grow and shrink with every Ready, a few on wider screens.
 */
export function areNamed(names: readonly string[], phone: boolean): boolean {
  const letters = names.join(', ').length;
  return phone ? names.length === 1 && letters <= 14 : names.length <= 3 && letters <= 60;
}
