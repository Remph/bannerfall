import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  formatDateTime,
  formatGameDateTime,
  formatShortDay,
  formatTravel,
  formatWhen,
  formatWhenBeside,
} from './format';
import { gameTime, setTurnClock, TURN_MS, turnAt, type TurnClock } from './serverTime';
import { landingOf, lengthInTurns, showHours, untilInTurns, whenInTurns, wholeTurns } from './turnTime';

const HOUR = 3_600_000;
const start = Date.parse('2027-01-10T18:30:00Z');
/** Turn 15 is being planned: the game's clock stands at its start. */
const clock: TurnClock = { number: 15, startMs: start, nowMs: start };
const at = (hours: number) => start + hours * HOUR;

describe('times in a world in turns', () => {
  beforeEach(() => setTurnClock(clock));
  afterEach(() => {
    showHours(false);
    setTurnClock(null);
  });

  it('counts turns from the opening, a turn’s last moment included', () => {
    expect(turnAt(at(0), clock)).toBe(15); // an order of now
    expect(turnAt(at(0.1), clock)).toBe(15);
    expect(turnAt(at(24), clock)).toBe(15);
    expect(turnAt(at(24) + 1, clock)).toBe(16);
    expect(turnAt(at(-0.1), clock)).toBe(14);
    expect(turnAt(at(-24 * 20), clock)).toBe(1); // before the opening there is no turn
  });

  it('says a time as part of a sentence in both languages', () => {
    expect(whenInTurns(at(5), clock, 'en')).toBe('this turn');
    expect(whenInTurns(at(30), clock, 'en')).toBe('next turn');
    expect(whenInTurns(at(60), clock, 'en')).toBe('in turn 17');
    expect(whenInTurns(at(-3), clock, 'en')).toBe('in turn 14');
    expect(whenInTurns(at(5), clock, 'de')).toBe('diese Runde');
    expect(whenInTurns(at(30), clock, 'de')).toBe('nächste Runde');
    expect(whenInTurns(at(60), clock, 'de')).toBe('in Runde 17');
  });

  it('names a day of the statistics after its turn, never "turn 0"', () => {
    expect(formatShortDay('2027-01-10', 'en')).toBe('Turn 15');
    expect(formatShortDay('2027-01-09', 'de')).toBe('Runde 14');
    setTurnClock({ ...clock, number: 1 });
    expect(formatShortDay('2027-01-09', 'en')).toBe('Turn 1');
  });

  it('counts down in turns', () => {
    expect(untilInTurns(at(5), clock, 'en')).toBe('this turn');
    expect(untilInTurns(at(30), clock, 'en')).toBe('next turn');
    expect(untilInTurns(at(60), clock, 'de')).toBe('in 2 Runden');
  });

  it('keeps two marches of one turn apart once the hours are shown', () => {
    const [first, second] = [at(3) + 26 * 60_000, at(3) + 41 * 60_000];
    expect(whenInTurns(first, clock, 'en')).toBe(whenInTurns(second, clock, 'en'));
    showHours(true);
    expect(whenInTurns(first, clock, 'en')).toBe('this turn, 3:26');
    expect(whenInTurns(second, clock, 'en')).toBe('this turn, 3:41');
    expect(untilInTurns(at(31), clock, 'en')).toBe('31:00 h');
    // the hour is that of its own turn, not the time from now
    expect(whenInTurns(at(31), clock, 'en')).toBe('next turn, 7:00');
  });

  it('says how long a way is', () => {
    expect(lengthInTurns(7 * 3600, 'en')).toBe('under a turn');
    expect(lengthInTurns(25 * 3600, 'en')).toBe('over a turn');
    expect(lengthInTurns(50 * 3600, 'de')).toBe('über 2 Runden');
    expect(lengthInTurns(7 * 3600, 'de', true)).toBe('7:00 h');
  });

  it('lands an attack on somebody a turn later when it would land in the turn it is sent', () => {
    const hours = (count: number) => count * 3600;
    expect(landingOf(hours(3), start, true)).toBe(at(27));
    expect(landingOf(hours(3), start, false)).toBe(at(3)); // barbarians get no warning
    expect(landingOf(hours(30), start, true)).toBe(at(30));
  });

  it('reaches every function that writes a time of the game, and leaves real dates alone', () => {
    expect(formatWhen(at(30), start, 'en')).toBe('next turn');
    expect(formatGameDateTime(at(-30), 'en')).toBe('in turn 13');
    expect(formatWhenBeside(at(30), start, 'en')).toBe('in turn 16');
    expect(formatTravel(3600, 'en')).toBe('under a turn');
    expect(formatDateTime(Date.parse('2026-11-07T17:00:00Z'), 'en', 'UTC')).toContain('7 Nov');
  });

  it('stands still: whatever the real time is, the game’s is the turn’s start', () => {
    expect(gameTime(0)).toBe(start);
    expect(gameTime(start + 90 * TURN_MS)).toBe(start);
  });

  it('gives hours of the settings as turns only when they are whole ones', () => {
    expect(wholeTurns(120)).toBe(5);
    expect(wholeTurns(36)).toBeUndefined();
  });
});

describe('landingOf in every other world', () => {
  it('is the time of arrival', () => {
    expect(landingOf(3600, start, true)).toBe(at(1));
  });
});
