import { isNight } from './nightBonus';

/**
 * The nights of a Blitz (02-game-rules §33.2): the world stands still from `startHour` to `endHour`
 * in `zone`, across midnight if the end is the smaller one, and every game clock moves on by the
 * night. Mirrors the server's `RestHours`.
 */
export interface RestHours {
  startHour: number;
  endHour: number;
  /** An IANA time zone, e.g. "Europe/Berlin". */
  zone: string;
}

/** A stretch of time in milliseconds since 1970. */
interface Night {
  start: number;
  end: number;
}

const HOUR_MS = 3_600_000;
const QUARTER_MS = HOUR_MS / 4;
/** Nobody plays a Blitz for longer; a mistyped year must not count nights forever. */
const MAX_SPAN_MS = 60 * 24 * HOUR_MS;

function nextQuarter(ms: number): number {
  return Math.floor(ms / QUARTER_MS) * QUARTER_MS + QUARTER_MS;
}

/**
 * The first night that ends after `ms`, cut off at `ms` itself if it has begun by then; null
 * without nights. A night starts and ends on a full hour in its zone, and every zone's hours start on
 * a quarter of an hour, so looking at the quarters is enough (also when the clocks change). A night
 * that has not begun by `until` is null too: most game times are minutes away, and lists of them are
 * worked out again every second.
 */
function nextNight(rest: RestHours, ms: number, until: number): Night | null {
  if (rest.startHour === rest.endHour) {
    return null;
  }
  let start = ms;
  while (!isNight(rest, start)) {
    start = nextQuarter(start);
    if (start >= until) {
      return null;
    }
  }
  let end = start;
  while (isNight(rest, end)) {
    end = nextQuarter(end);
  }
  return { start, end };
}

/**
 * When a game time comes on the clock on the wall: `gameMs` as the server has it now, moved on by
 * every night between `fromMs` (the game time now) and it, as the server will do. A moment exactly at
 * the start of a night still happens before it.
 */
export function wallTime(rest: RestHours, gameMs: number, fromMs: number): number {
  let at = gameMs;
  let from = fromMs;
  while (at > from && at - fromMs < MAX_SPAN_MS) {
    const night = nextNight(rest, from, at);
    if (night === null) {
      break;
    }
    at += night.end - night.start;
    from = night.end;
  }
  return at;
}

/** The time between two moments that is played, without the nights in it, in milliseconds; null if they are no span a Blitz can have. */
export function playedMs(rest: RestHours, fromMs: number, toMs: number): number | null {
  if (toMs <= fromMs || toMs - fromMs > MAX_SPAN_MS) {
    return null;
  }
  let played = toMs - fromMs;
  let at = fromMs;
  while (at < toMs) {
    const night = nextNight(rest, at, toMs);
    if (night === null) {
      break;
    }
    played -= Math.min(night.end, toMs) - night.start;
    at = night.end;
  }
  return played;
}

/** Whether the world rests at `ms`, so it can't end then: after the start of a night and before its end. */
export function insideNight(rest: RestHours, ms: number): boolean {
  return rest.startHour !== rest.endHour && isNight(rest, ms) && isNight(rest, ms - 1);
}
