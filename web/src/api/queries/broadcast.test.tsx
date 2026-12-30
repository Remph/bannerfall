// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { turnWorld } from '../../testing/fixtures';
import { api } from '../client';
import { useBroadcasts } from './broadcast';
import { worldQueryKey, type World } from './world';

describe('useBroadcasts', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('asks only once the world is open: before that the server refuses', async () => {
    const asked = vi.spyOn(api, 'GET').mockResolvedValue({ data: [], response: new Response() });
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    const phase = (now: World['phase']) => client.setQueryData<World>(worldQueryKey, { ...turnWorld, phase: now });
    phase('PREGAME');
    const { rerender } = renderHook(() => useBroadcasts(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    await Promise.resolve();
    expect(asked).not.toHaveBeenCalled();

    phase('OPEN');
    rerender();
    await waitFor(() => expect(asked).toHaveBeenCalledTimes(1));
  });
});
