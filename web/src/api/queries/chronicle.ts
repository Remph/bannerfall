import { useQuery } from '@tanstack/react-query';
import { api, expectData } from '../client';
import type { components } from '../schema';

export type Chronicle = components['schemas']['ChronicleDto'];
export type ChronicleEntry = components['schemas']['ChronicleEntry'];
export type ChronicleFacts = components['schemas']['ChronicleFacts'];
export type ChronicleSide = components['schemas']['ChronicleSide'];
export type ChroniclePlayer = components['schemas']['ChroniclePlayer'];
export type ChronicleMap = components['schemas']['ChronicleMap'];
export type ChronicleFrame = components['schemas']['ChronicleFrame'];
export type ChronicleMapSide = components['schemas']['ChronicleMapSide'];

export const chronicleQueryKey = ['chronicle'] as const;
/** Under the chronicle's key: a world that ends again throws both away together. */
export const replayPageQueryKey = (page: number) => [...chronicleQueryKey, 'frames', page] as const;

/**
 * GET /api/chronicle (02-game-rules §32): the story of the world once it has ended. Nothing
 * in it changes any more, so it is read once.
 */
export function useChronicle(enabled = true) {
  return useQuery({
    queryKey: chronicleQueryKey,
    queryFn: () => expectData(api.GET('/api/chronicle')),
    enabled,
    staleTime: Infinity,
  });
}

/**
 * GET /api/chronicle/frames: one page of the replay's days. Its first frame names every village, so a
 * page is drawn without the ones before it.
 */
export function useReplayPage(page: number, enabled = true) {
  return useQuery({
    queryKey: replayPageQueryKey(page),
    queryFn: () => expectData(api.GET('/api/chronicle/frames', { params: { query: { page } } })),
    enabled,
    staleTime: Infinity,
  });
}
