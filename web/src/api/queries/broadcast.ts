import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { withBroadcast } from '../../game/broadcast';
import { api, expectData } from '../client';
import type { components } from '../schema';
import { useWorld } from './world';

/** A popup message of the host as `GET /api/broadcasts` and `/topic/broadcast` send it. */
export type Broadcast = components['schemas']['BroadcastDto'];

/** The broadcasts of the last ten minutes, oldest first; live ones are added by the realtime layer. */
export const broadcastsQueryKey = ['broadcasts'] as const;

/** Adds a broadcast that came over STOMP. */
export function addBroadcast(queryClient: QueryClient, broadcast: Broadcast): void {
  queryClient.setQueryData<Broadcast[]>(broadcastsQueryKey, (list) => withBroadcast(list ?? [], broadcast));
}

export function useBroadcasts() {
  const queryClient = useQueryClient();
  const phase = useWorld().data?.phase;
  return useQuery({
    // the server refuses the question until the world opens
    enabled: phase !== undefined && phase !== 'PREGAME',
    queryKey: broadcastsQueryKey,
    queryFn: async () => {
      const latest = await expectData(api.GET('/api/broadcasts'));
      // live ones may have come while the answer was on its way
      return (queryClient.getQueryData<Broadcast[]>(broadcastsQueryKey) ?? []).reduce(
        (list, live) => withBroadcast(list, live),
        latest,
      );
    },
  });
}
