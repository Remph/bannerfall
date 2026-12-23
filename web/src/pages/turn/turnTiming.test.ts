import { describe, expect, it } from 'vitest';
import { hoursText, parseTurnHours } from './turnHours';
import { hoursToTurns, parseTurnTiming, turnsToHours, withPace } from './turnTiming';

describe('the hours a turn runs at', () => {
  it('are read however they are typed', () => {
    expect(parseTurnHours('12, 20')).toEqual([12, 20]);
    expect(parseTurnHours('20:00 8;12')).toEqual([8, 12, 20]);
    expect(parseTurnHours('0')).toEqual([0]);
    expect(parseTurnHours('12, 12')).toEqual([12]);
  });

  it('are one to four hours of a day', () => {
    for (const text of ['', '24', 'noon', '12, x', '1 2 3 4 5', '12:30']) {
      expect([text, parseTurnHours(text)]).toEqual([text, null]);
    }
  });

  it('are said in a sentence', () => {
    expect(hoursText([20, 12], 'and')).toBe('12:00 and 20:00');
    expect(hoursText([8], 'and')).toBe('08:00');
    expect(hoursText([8, 12, 20], 'und')).toBe('08:00, 12:00 und 20:00');
  });
});

describe('withPace', () => {
  const timing = { turnPace: 'DAILY', turnMinutes: '6', turnHours: 'noon', turnLimit: '40' } as const;

  it('never leaves a wrong value in a field that is no longer shown', () => {
    const atTable = { ...timing, ...withPace(timing, 'TABLE') };
    expect(atTable).toEqual({ ...timing, turnPace: 'TABLE', turnHours: '12, 20' });
    expect(parseTurnTiming(atTable)).not.toBeNull();
    const byDay = { ...atTable, turnMinutes: '', ...withPace({ ...atTable, turnMinutes: '' }, 'DAILY') };
    expect(byDay.turnMinutes).toBe('4');
  });

  it('keeps what is right, and what is still shown', () => {
    const hours = { ...timing, turnHours: '8' };
    expect(withPace(hours, 'TABLE')).toEqual({ turnPace: 'TABLE' });
    expect(withPace(timing, 'DAILY')).toEqual({ turnPace: 'DAILY' });
  });
});

describe('parseTurnTiming', () => {
  const timing = { turnPace: 'TABLE', turnMinutes: '4', turnHours: '12, 20', turnLimit: '40' } as const;

  it('gives the four values', () => {
    expect(parseTurnTiming(timing)).toEqual({ turnPace: 'TABLE', turnMinutes: 4, turnHours: [12, 20], turnLimit: 40 });
    expect(parseTurnTiming({ ...timing, turnLimit: '0' })?.turnLimit).toBe(0); // no end
  });

  it('gives nothing while one is outside the server’s limits', () => {
    for (const wrong of [
      { turnMinutes: '0' },
      { turnMinutes: '61' },
      { turnMinutes: '2.5' },
      { turnHours: '' },
      { turnLimit: '501' },
      { turnLimit: '-1' },
    ]) {
      expect([wrong, parseTurnTiming({ ...timing, ...wrong })]).toEqual([wrong, null]);
    }
  });
});

describe('hours of a setting as turns', () => {
  it('go there and back', () => {
    expect(hoursToTurns('120')).toBe('5');
    expect(turnsToHours('5')).toBe('120');
    expect(hoursToTurns('36')).toBe('1.5');
    expect(turnsToHours('1.5')).toBe('36');
  });

  it('leave a field alone that holds no number', () => {
    expect(hoursToTurns('')).toBe('');
    expect(turnsToHours('')).toBe('');
  });
});
