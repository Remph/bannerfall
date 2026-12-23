import { wallTime, type RestHours } from './restHours';

/**
 * Difference between the server clock and this device's clock. Every API response carries the
 * header X-Server-Time; the client records it here. Countdowns and ticking resources use
 * serverNow() / useServerNow() (useServerTime.ts) as "now", so a wrong phone clock doesn't matter.
 *
 * The service worker uses this module too, so nothing here may import React.
 */
const MAX_SAMPLES = 5;

export interface ServerClock {
  record(serverTimeHeader: string | null, localNowMs: number): void;
  /** Median of the last samples (one slow response doesn't throw it off); 0 before the first sample. */
  offsetMs(): number;
}

export function createServerClock(): ServerClock {
  const samples: number[] = [];
  return {
    record(serverTimeHeader, localNowMs) {
      if (serverTimeHeader === null) {
        return;
      }
      const serverNowMs = Date.parse(serverTimeHeader);
      if (Number.isNaN(serverNowMs)) {
        return;
      }
      samples.push(serverNowMs - localNowMs);
      if (samples.length > MAX_SAMPLES) {
        samples.shift();
      }
    },
    offsetMs() {
      return median(samples);
    },
  };
}

/** The one instance the app uses. */
export const serverClock = createServerClock();

/** "Now" by the server's clock, in milliseconds since 1970. */
export function serverNow(): number {
  return Date.now() + serverClock.offsetMs();
}

/**
 * Whole seconds left until `untilMs`, rounded up: a countdown shows 0:00:01 during the last second
 * and 0:00:00 from the moment the time is reached.
 */
export function secondsUntil(untilMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((untilMs - nowMs) / 1000));
}

/** Milliseconds until the next full second (plus a few ms, so the timer surely lands after it). */
export function msUntilNextSecond(nowMs: number): number {
  return 1000 - (nowMs % 1000) + 5;
}

/*
 * One shared ticker for the whole app: a single timer fires on every full server second and tells
 * all subscribed components at once, so every counter on screen changes in the same render. The
 * timer only runs while at least one component listens.
 */
type Listener = () => void;

const listeners = new Set<Listener>();
let tickNow = serverNow();
let timer: ReturnType<typeof setTimeout> | undefined;

function tick(): void {
  tickNow = serverNow();
  timer = setTimeout(tick, msUntilNextSecond(tickNow));
  // a copy, so a listener that unsubscribes during the loop doesn't disturb it
  [...listeners].forEach((listener) => listener());
}

/** Exported for tests; components use useServerNow(). Returns the unsubscribe function. */
export function subscribeToTicks(listener: Listener): () => void {
  listeners.add(listener);
  if (timer === undefined) {
    tickNow = serverNow();
    timer = setTimeout(tick, msUntilNextSecond(tickNow));
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };
}

/**
 * The time of the last tick. React may call this several times per render and expects the same
 * value each time, so it only changes on a tick – or, while nobody listens, once it is a second old.
 */
export function currentTick(): number {
  if (timer === undefined) {
    const now = serverNow();
    if (now - tickNow >= 1000) {
      tickNow = now;
    }
  }
  return tickNow;
}

/*
 * A world that has ended is frozen (02-game-rules §22): its game time stands still at the end,
 * so resources stop counting and countdowns stop. A solo world the host paused stands still the
 * same way at the moment he paused it, and a Blitz at the moment it fell asleep for the night. The app
 * layout sets the moment from GET /api/world (`endedAt`, `pausedAt` or `rest.since`). The server clock itself (ServerClock) keeps running.
 */
let frozenAtMs: number | null = null;

/** When the world ended, was paused or fell asleep, in milliseconds; null while it runs. */
export function setFrozenAt(atMs: number | null): void {
  frozenAtMs = atMs;
}

/** Where the game's own clock stands in a world in turns (02-game-rules §35), and in which turn. */
export interface TurnClock {
  /** The turn being planned, 1 for the first; in an ended world the last one. */
  number: number;
  /** When that turn starts, in game time (ms). It lasts `TURN_MS`. */
  startMs: number;
  /** The standing moment (ms): `startMs` while everybody plans, the turn's end in a world that ended with it. */
  nowMs: number;
}

/** One turn is one day of the game's clock, whatever the world's speed. */
export const TURN_MS = 24 * 3_600_000;

let turn: TurnClock | null = null;

/**
 * Where the world in turns stands, set by the app layout from GET /api/world; null in every other
 * world. Everything on screen follows at once: the shared ticker tells its listeners.
 */
export function setTurnClock(next: TurnClock | null): void {
  if (next?.number === turn?.number && next?.startMs === turn?.startMs && next?.nowMs === turn?.nowMs) {
    return;
  }
  turn = next;
  [...listeners].forEach((listener) => listener());
}

/** The clock of a world in turns, or null in every other world. */
export function turnClock(): TurnClock | null {
  return turn;
}

/** The turn a game time falls into: 1 for the first, later ones for what lies ahead. */
export function turnAt(ms: number, clock: TurnClock): number {
  // what falls exactly on a turn's end belongs to that turn; an order of now, exactly on its start, to this one
  const turns =
    ms <= clock.startMs ? Math.floor((ms - clock.startMs) / TURN_MS) : Math.ceil((ms - clock.startMs) / TURN_MS) - 1;
  return Math.max(1, clock.number + turns);
}

/**
 * `nowMs` in game time: the moment the world stands still at if it does, otherwise `nowMs` itself.
 * A world in turns has a clock of its own, usually far ahead of the real one.
 */
export function gameTime(nowMs: number): number {
  if (turn !== null) {
    return turn.nowMs;
  }
  return frozenAtMs !== null && frozenAtMs < nowMs ? frozenAtMs : nowMs;
}

/** currentTick() in game time. */
export function currentGameTick(): number {
  return gameTime(currentTick());
}

/** serverNow() in game time, for what is worked out once and doesn't tick. */
export function gameNow(): number {
  return gameTime(serverNow());
}

/**
 * Runs `work` shortly after the game time `atMs` has come: the data is loaded again when an order
 * ends or troops arrive. In a world in turns nothing comes by itself, and what happened in a turn is
 * loaded with it. Returns the clean-up for an effect.
 */
export function afterGameTime(atMs: number, delayMs: (atMs: number, nowMs: number) => number, work: () => void) {
  if (turn !== null) {
    return () => {};
  }
  const timer = setTimeout(work, delayMs(atMs, serverNow()));
  return () => clearTimeout(timer);
}

let restHours: RestHours | null = null;

/** The nights of a Blitz, set by the app layout; null in every other world. */
export function setRestHours(rest: RestHours | null): void {
  restHours = rest;
}

/**
 * When a game time still ahead comes on the clock on the wall: a Blitz stands still at night, so an
 * arrival in twenty minutes at a quarter to eleven comes in the morning. In every other world, and
 * for what lies behind, the time itself.
 */
export function clockTime(ms: number, nowMs: number): number {
  return restHours === null ? ms : wallTime(restHours, ms, gameTime(nowMs));
}

export function median(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  // With noUncheckedIndexedAccess, sorted[i] is `number | undefined`; `?? 0` handles the impossible case.
  if (sorted.length % 2 === 1) {
    return sorted[middle] ?? 0;
  }
  return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}
