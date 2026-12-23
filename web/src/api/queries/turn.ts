import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api, expectData } from '../client';
import type { components } from '../schema';
import { useWorld, worldQueryKey, type World } from './world';

export type Turn = components['schemas']['TurnDto'];
export type TurnInfo = components['schemas']['TurnInfoDto'];
export type TurnPlayer = components['schemas']['TurnPlayer'];
export type TurnSummary = components['schemas']['TurnSummaryDto'];
export type TurnControl = components['schemas']['TurnControlRequest'];

/** GET /api/turn and GET /api/turn/summary: a world in turns (02-game-rules §35). */
export const turnQueryKey = ['turn'] as const;
export const turnPlayersQueryKey = ['turn', 'players'] as const;
export const turnSummaryQueryKey = (turn: number) => ['turn', 'summary', turn] as const;

/** Whether this world is played in turns. */
export function useWorldInTurns(): boolean {
  return useWorld().data?.mode === 'TURNS';
}

/** GET /api/turn: the turn being planned, and who is ready. TURN_CHANGED loads it again. */
export function useTurn(enabled: boolean) {
  return useQuery({
    queryKey: turnPlayersQueryKey,
    queryFn: () => expectData(api.GET('/api/turn')),
    enabled,
  });
}

/** The answer says all there is: the players' list and the timer in GET /api/world. */
export function keepTurn(queryClient: QueryClient, turn: Turn): void {
  // an answer from before the turn ran must take neither back to it: the Ready of the turn that is over
  // would stand in the new one
  const number = queryClient.getQueryData<World>(worldQueryKey)?.turn?.number;
  if (number !== undefined && number > turn.turn.number) {
    return;
  }
  queryClient.setQueryData<Turn>(turnPlayersQueryKey, turn);
  queryClient.setQueryData<World>(worldQueryKey, (world) =>
    world?.turn == null ? world : { ...world, turn: turn.turn },
  );
}

/** PUT /api/turn/ready: the player is done planning, or takes it back. */
export function useSetReady() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ready: boolean) => expectData(api.PUT('/api/turn/ready', { body: { ready } })),
    onSuccess: (turn) => keepTurn(queryClient, turn),
    onError: () => queryClient.invalidateQueries({ queryKey: turnQueryKey }),
  });
}

/** PUT /api/turn/away: the others don't wait for the player, or do again. */
export function useSetAway() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (away: boolean) => expectData(api.PUT('/api/turn/away', { body: { away } })),
    onSuccess: (turn) => keepTurn(queryClient, turn),
    onError: () => queryClient.invalidateQueries({ queryKey: turnQueryKey }),
  });
}

/**
 * GET /api/turn/summary?turn=: what a turn brought the player. A turn that is over changes only by
 * its reports being read or deleted. `keepLast`: the last one stays until the next is loaded.
 */
export function useTurnSummary(turn: number | null, keepLast = false) {
  return useQuery({
    queryKey: turnSummaryQueryKey(turn ?? 0),
    queryFn: () => expectData(api.GET('/api/turn/summary', { params: { query: { turn: turn ?? undefined } } })),
    enabled: turn !== null && turn > 0,
    placeholderData: keepLast ? keepPreviousData : undefined,
  });
}

/** PUT /api/admin/turn: the host stops the timer or changes the pace. What is left out stays. */
export function useControlTurn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: Partial<TurnControl>) =>
      expectData(
        api.PUT('/api/admin/turn', {
          body: { stopped: null, pace: null, minutes: null, hours: null, limit: null, ...change },
        }),
      ),
    // the host's answer has no `me`, so the list is asked for again
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: turnQueryKey }),
        queryClient.invalidateQueries({ queryKey: worldQueryKey, exact: true }),
      ]),
  });
}

/** POST /api/admin/turn/run: the turn runs within a moment, whoever is ready. */
export function useRunTurn() {
  return useMutation({
    mutationFn: async () => {
      await api.POST('/api/admin/turn/run');
    },
  });
}
