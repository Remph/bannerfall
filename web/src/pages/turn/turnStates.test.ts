import { describe, expect, it } from 'vitest';
import type { Turn } from '../../api/queries/turn';
import { turnInfo } from '../../testing/fixtures';
import { areNamed, timerState, waitingFor } from './turnStates';

const now = Date.parse('2026-11-21T19:00:00Z');
const inSeconds = (seconds: number) => new Date(now + seconds * 1000).toISOString();

describe('timerState', () => {
  it('counts down at a table, and is almost up in the last half minute', () => {
    expect(timerState({ ...turnInfo, deadline: inSeconds(161) }, now)).toEqual({
      kind: 'left',
      seconds: 161,
      almostUp: false,
    });
    expect(timerState({ ...turnInfo, deadline: inSeconds(30) }, now)).toMatchObject({ almostUp: true });
    expect(timerState({ ...turnInfo, deadline: inSeconds(-5) }, now)).toMatchObject({ seconds: 0 });
  });

  it('never says more than the turn has, when this device is a little behind', () => {
    expect(timerState({ ...turnInfo, minutes: 4, deadline: inSeconds(240.3) }, now)).toMatchObject({ seconds: 240 });
  });

  it('stands while the host has stopped it and waits while nobody is here', () => {
    expect(timerState({ ...turnInfo, stopped: true, deadline: null }, now)).toEqual({ kind: 'stopped' });
    expect(timerState({ ...turnInfo, deadline: null }, now)).toEqual({ kind: 'waits' });
  });

  it('says the hour by the day, and counts only the last one', () => {
    const daily = { ...turnInfo, pace: 'DAILY' as const };
    expect(timerState({ ...daily, deadline: inSeconds(9 * 3600) }, now)).toEqual({
      kind: 'at',
      atMs: now + 9 * 3_600_000,
    });
    expect(timerState({ ...daily, deadline: inSeconds(1800) }, now)).toMatchObject({ kind: 'left', seconds: 1800 });
  });
});

describe('waitingFor', () => {
  const turn = (me: Turn['me'], others: Turn['players'][number]['state'][]): Turn => ({
    turn: turnInfo,
    me,
    players: [
      ...(me === null ? [] : [{ id: 1, name: 'Ann', state: me }]),
      ...others.map((state, index) => ({ id: index + 2, name: `P${index + 2}`, state })),
    ],
  });

  it('names who is still planning, never the player', () => {
    expect(waitingFor(turn('PLANNING', ['PLANNING', 'READY', 'PLANNING']), 1)).toEqual({
      kind: 'planning',
      names: ['P2', 'P4'],
    });
  });

  it('says when only the player is missing, also when the others are away', () => {
    expect(waitingFor(turn('PLANNING', ['READY', 'AWAY']), 1)).toEqual({ kind: 'onlyYou' });
    expect(waitingFor(turn('PLANNING', ['AWAY', 'AWAY']), 1)).toEqual({ kind: 'alone' });
    expect(waitingFor(turn('PLANNING', []), 1)).toEqual({ kind: 'alone' });
  });

  it('waits for nobody once all are ready, and not for a player who is away or has no village', () => {
    expect(waitingFor(turn('READY', ['READY', 'AWAY']), 1)).toEqual({ kind: 'nobody' });
    expect(waitingFor(turn('AWAY', ['PLANNING']), 1)).toEqual({ kind: 'away' });
    expect(waitingFor(turn(null, ['READY']), 1)).toEqual({ kind: 'watching' });
    expect(waitingFor(turn(null, ['PLANNING']), 1)).toEqual({ kind: 'planning', names: ['P2'] });
  });
});

describe('areNamed', () => {
  it('names one short name on a phone, a few on a wide screen, and counts the rest', () => {
    expect(areNamed(['Ann'], true)).toBe(true);
    expect(areNamed(['Ann', 'Ben'], true)).toBe(false);
    expect(areNamed(['Wilhelmina_vom_Berg'], true)).toBe(false);
    expect(areNamed(['Wilhelmina_vom_Berg', 'Maximilian_Eisenarm'], false)).toBe(true);
    expect(areNamed(['A', 'B', 'C', 'D'], false)).toBe(false);
  });
});
