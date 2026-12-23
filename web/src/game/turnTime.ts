import type { Language } from '../i18n/language';
import { turnWords } from '../i18n/turnWords';
import { TURN_MS, turnAt, turnClock, type TurnClock } from './serverTime';

/**
 * Times in a world in turns (02-game-rules §35): the turn first, "this turn", "next turn", "in turn
 * 17", and the hours of the game's clock behind a tap. The one place that puts a game time into
 * these words; `format.ts` and `Countdown` ask it, so every row follows. The service worker uses this module
 * too, so nothing here may import React.
 */

/*
 * Whether the hours are shown. One switch for the whole screen: which of two marches of the same
 * turn lands first only shows when both show their hours.
 */
let hoursShown = false;
const listeners = new Set<() => void>();

export function areHoursShown(): boolean {
  return hoursShown;
}

export function showHours(shown: boolean): void {
  if (shown !== hoursShown) {
    hoursShown = shown;
    [...listeners].forEach((listener) => listener());
  }
}

/** Exported for useHoursShown(). Returns the unsubscribe function. */
export function subscribeToHours(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** "7:26" of 26,760 seconds; with seconds "7:26:05". No leading zero, so it can't be taken for a clock on the wall. */
function hoursAndMinutes(seconds: number, exact = false): string {
  const whole = Math.max(0, Math.floor(seconds));
  const pad = (value: number) => String(value).padStart(2, '0');
  const time = `${Math.floor(whole / 3600)}:${pad(Math.floor((whole % 3600) / 60))}`;
  return exact ? `${time}:${pad(whole % 60)}` : time;
}

/** What is left until a game time: "this turn", "next turn", "in 2 turns"; tapped "31:26 h". */
export function untilInTurns(ms: number, clock: TurnClock, language: Language, hours = hoursShown): string {
  const words = turnWords[language];
  if (hours) {
    return words.hours(hoursAndMinutes(Math.ceil((ms - clock.nowMs) / 1000)));
  }
  const ahead = turnAt(ms, clock) - clock.number;
  return ahead <= 0 ? words.thisTurn : ahead === 1 ? words.nextTurn : words.inTurns(ahead);
}

/**
 * The turn of a game time as part of a sentence: "this turn", "next turn", "in turn 17", for what is
 * over "in turn 12". `numbered` always says the number: beside a time left, "next turn · arrives in
 * turn 15". Tapped, the hour of that turn follows ("in turn 15, 7:26"), which keeps two marches
 * apart; `exact` with its seconds.
 */
export function whenInTurns(
  ms: number,
  clock: TurnClock,
  language: Language,
  {
    exact = false,
    numbered = false,
    hours = hoursShown,
  }: { exact?: boolean; numbered?: boolean; hours?: boolean } = {},
): string {
  const words = turnWords[language];
  const turn = turnAt(ms, clock);
  const ahead = turn - clock.number;
  const name = numbered || ahead < 0 || ahead > 1 ? words.inTurn(turn) : ahead === 0 ? words.thisTurn : words.nextTurn;
  return hours ? `${name}, ${hourOfTurn(ms, clock, exact)}` : name;
}

/** How far into its turn a game time lies: "7:26". Every turn starts at 0:00, whenever the world was opened. */
export function hourOfTurn(ms: number, clock: TurnClock, exact = false): string {
  const start = clock.startMs + (turnAt(ms, clock) - clock.number) * TURN_MS;
  return hoursAndMinutes((ms - start) / 1000, exact);
}

/** How long a way takes: "under a turn", "over 2 turns"; tapped "7:26 h". */
export function lengthInTurns(seconds: number, language: Language, hours = hoursShown): string {
  const words = turnWords[language];
  if (hours) {
    return words.hours(hoursAndMinutes(seconds));
  }
  const full = Math.floor((seconds * 1000) / TURN_MS);
  return full === 0 ? words.under : words.over(full);
}

/**
 * When an attack sent now lands: in a world in turns never in the turn it is sent if somebody lives
 * there, because they get a turn of warning (`warned`, the server's rule for a day more).
 */
export function landingOf(travelSeconds: number, nowMs: number, warned: boolean): number {
  const clock = turnClock();
  const ms = nowMs + travelSeconds * 1000;
  return clock !== null && warned && turnAt(ms, clock) <= clock.number ? ms + TURN_MS : ms;
}

/** 120 → 5 turns; undefined if the hours make no whole turns. */
export function wholeTurns(hours: number): number | undefined {
  const turns = (hours * 3_600_000) / TURN_MS;
  return Number.isInteger(turns) ? turns : undefined;
}
