import { afterEach, describe, expect, it } from 'vitest';
import { formatWhen, formatWhenExact } from './format';
import { insideNight, playedMs, wallTime, type RestHours } from './restHours';
import { clockTime, setFrozenAt, setRestHours } from './serverTime';

const nights: RestHours = { startHour: 23, endHour: 8, zone: 'Europe/Berlin' };
const none: RestHours = { startHour: 0, endHour: 0, zone: 'Europe/Berlin' };

/** November: Berlin is an hour ahead of UTC. */
const berlin = (local: string) => Date.parse(`2026-11-${local}:00+01:00`);

describe('the nights of a Blitz', () => {
  it('a time before the next night stays, one after it comes that much later', () => {
    const now = berlin('06T22:40');
    expect(wallTime(nights, berlin('06T22:50'), now)).toBe(berlin('06T22:50'));
    expect(wallTime(nights, berlin('06T23:00'), now)).toBe(berlin('06T23:00'));
    expect(wallTime(nights, berlin('06T23:10'), now)).toBe(berlin('07T08:10'));
    // sixteen hours after the first night's start: the second night comes in between as well
    expect(wallTime(nights, berlin('07T15:00'), now)).toBe(berlin('08T09:00'));
    expect(wallTime(none, berlin('07T15:00'), now)).toBe(berlin('07T15:00'));
    // what lies behind stays
    expect(wallTime(nights, berlin('06T12:00'), now)).toBe(berlin('06T12:00'));
  });

  it('counts the played hours of the weekend', () => {
    const hours = (from: string, to: string, rest = nights) => {
      const played = playedMs(rest, berlin(from), berlin(to));
      return played === null ? null : played / 3_600_000;
    };
    expect(hours('06T18:00', '08T22:00')).toBe(34);
    expect(hours('06T18:00', '08T22:00', none)).toBe(52);
    expect(hours('07T03:00', '08T02:00')).toBe(15);
    expect(hours('07T01:00', '07T02:00')).toBe(0);
    expect(hours('08T22:00', '06T18:00')).toBeNull();
  });

  it('counts a night with a changed clock as long as it is', () => {
    // 2026-10-25: three o'clock comes twice, the night has ten hours
    const from = Date.parse('2026-10-24T18:00:00+02:00');
    const to = Date.parse('2026-10-25T18:00:00+01:00');
    expect(playedMs(nights, from, to)).toBe(15 * 3_600_000);
  });

  it('the end may lie on the hours of the night, not between them', () => {
    expect(insideNight(nights, berlin('06T23:00'))).toBe(false);
    expect(insideNight(nights, berlin('06T23:01'))).toBe(true);
    expect(insideNight(nights, berlin('07T07:59'))).toBe(true);
    expect(insideNight(nights, berlin('07T08:00'))).toBe(false);
    expect(insideNight(none, berlin('07T00:30'))).toBe(false);
  });
});

describe('times shown in a Blitz', () => {
  afterEach(() => {
    setRestHours(null);
    setFrozenAt(null);
  });

  it('an arrival after the night reads as the time it comes', () => {
    const now = berlin('06T22:55');
    const arrival = berlin('06T23:05');
    expect(formatWhenExact(arrival, now, 'en', 'Europe/Berlin')).toBe('23:05:00');
    setRestHours(nights);
    expect(formatWhenExact(arrival, now, 'en', 'Europe/Berlin')).toBe('Sat 08:05:00');
    expect(formatWhen(arrival, now, 'de', 'Europe/Berlin')).toBe('Sa., 08:05');
  });

  it('while the world rests, the time left counts from the moment it fell asleep', () => {
    setRestHours(nights);
    setFrozenAt(berlin('06T23:00'));
    expect(clockTime(berlin('06T23:05'), berlin('07T03:00'))).toBe(berlin('07T08:05'));
  });
});
