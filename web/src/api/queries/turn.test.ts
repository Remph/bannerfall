import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { turnInfo, turnWorld } from '../../testing/fixtures';
import { keepTurn, turnPlayersQueryKey, type Turn } from './turn';
import { worldQueryKey, type World } from './world';

const planning: Turn = { turn: turnInfo, me: 'PLANNING', players: [] };
const ready: Turn = { ...planning, me: 'READY' };

function clientWith(number: number): QueryClient {
  const client = new QueryClient();
  client.setQueryData(worldQueryKey, { ...turnWorld, turn: { ...turnInfo, number } });
  client.setQueryData(turnPlayersQueryKey, planning);
  return client;
}

describe('keepTurn', () => {
  it('takes the answer to "Ready" over', () => {
    const client = clientWith(turnInfo.number);
    const timed = { ...ready, turn: { ...turnInfo, minutes: turnInfo.minutes + 1 } };
    keepTurn(client, timed);
    expect(client.getQueryData(turnPlayersQueryKey)).toEqual(timed);
    expect(client.getQueryData<World>(worldQueryKey)?.turn).toEqual(timed.turn);
  });

  it('leaves the new turn alone when the answer comes after the turn has run', () => {
    const client = clientWith(turnInfo.number + 1);
    keepTurn(client, ready);
    expect(client.getQueryData(turnPlayersQueryKey)).toEqual(planning);
    expect(client.getQueryData<World>(worldQueryKey)?.turn?.number).toBe(turnInfo.number + 1);
  });
});
