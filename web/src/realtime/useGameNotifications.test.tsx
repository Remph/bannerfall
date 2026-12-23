// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { meQueryKey } from '../api/queries/auth';
import { mapQueryKey } from '../api/queries/map';
import { reportsQueryKey } from '../api/queries/reports';
import { ToastContext } from '../components/toasts';
import { doesTurnRun, setTurnRuns } from '../game/turnRuns';
import { I18nContext } from '../i18n';
import { en } from '../i18n/en';
import { useGameNotifications } from './useGameNotifications';

const me = {
  accountId: 1,
  username: 'ben',
  role: 'PLAYER',
  playerId: 7,
  points: 100,
  protectedUntil: '2026-10-06T12:00:00Z',
  needsRespawn: false,
  linked: false,
  respawnNearGuild: false,
  villages: [],
};
const report = (reportId: number, kind = 'ATTACK') => ({ type: 'REPORT_CREATED', reportId, kind, sharedBy: null });

function setUp() {
  const client = new QueryClient();
  client.setQueryData(meQueryKey, me);
  const invalidate = vi.spyOn(client, 'invalidateQueries').mockResolvedValue();
  const { result, unmount } = renderHook(() => useGameNotifications(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <I18nContext value={{ language: 'en', t: en, setLanguage: () => {} }}>
          <ToastContext value={() => {}}>{children}</ToastContext>
        </I18nContext>
      </QueryClientProvider>
    ),
  });
  const reloads = (key: readonly unknown[]) =>
    invalidate.mock.calls.filter(([filter]) => JSON.stringify(filter?.queryKey) === JSON.stringify(key)).length;
  return { notify: (body: unknown) => result.current(body), reloads, unmount, invalidate };
}

describe('what a battle loads again', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('the attack reports of two seconds load the map and the reports once', () => {
    const { notify, reloads } = setUp();
    for (let id = 1; id <= 20; id++) {
      notify(report(id));
      vi.advanceTimersByTime(90);
    }
    expect(reloads(mapQueryKey)).toBe(0);
    vi.advanceTimersByTime(200);
    expect(reloads(mapQueryKey)).toBe(1);
    expect(reloads(reportsQueryKey)).toBe(1);
    // the next battle starts a new wait
    notify(report(21));
    vi.advanceTimersByTime(2_000);
    expect(reloads(mapQueryKey)).toBe(2);
  });

  it('other reports load at once, and nothing after the game is left', () => {
    const { notify, reloads, unmount } = setUp();
    notify(report(1, 'SCOUT'));
    expect(reloads(mapQueryKey)).toBe(1);
    notify(report(2));
    unmount();
    vi.advanceTimersByTime(5_000);
    expect(reloads(mapQueryKey)).toBe(1);
  });
});

describe('a turn whose end gets lost', () => {
  const all = (invalidate: { mock: { calls: unknown[][] } }) =>
    invalidate.mock.calls.filter(([filter]) => filter === undefined || !('queryKey' in (filter as object))).length;

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    setTurnRuns(false);
    vi.useRealTimers();
  });

  it('loads everything after a while', () => {
    const { notify, invalidate } = setUp();
    notify({ type: 'TURN_RUNS', turn: 14 });
    expect(doesTurnRun()).toBe(true);
    vi.advanceTimersByTime(14_000);
    expect(all(invalidate)).toBe(0);
    vi.advanceTimersByTime(2_000);
    expect(all(invalidate)).toBe(1);
  });

  it('loads nothing again when GET /api/world told the new turn meanwhile', () => {
    const { notify, invalidate } = setUp();
    notify({ type: 'TURN_RUNS', turn: 14 });
    setTurnRuns(false);
    vi.advanceTimersByTime(20_000);
    expect(all(invalidate)).toBe(0);
  });
});
