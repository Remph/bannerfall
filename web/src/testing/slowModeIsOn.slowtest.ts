// Part of `pnpm test:slow` only: proves that slow mode really holds answers back. Without it a green
// slow run might be an ordinary one (after a refactor that stopped wrapping `fetch`, say). Eight
// answers all under a quarter of the maximum by chance: 1 in 65,536.
import { afterEach, describe, expect, it, vi } from 'vitest';

interface SlowModeStats {
  maxNetMs: number;
  calls: number;
  longestMs: number;
}

/** Set by slowMode.ts (the slow config's setup file); not imported, so a lost setup file fails here. */
function stats(): SlowModeStats {
  const found = (globalThis as { bannerfallSlowMode?: SlowModeStats }).bannerfallSlowMode;
  if (found === undefined) {
    throw new Error('slow mode is not installed: check setupFiles in vitest.slow.config.ts');
  }
  return found;
}

describe('slow mode', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('holds back the answers of a stubbed fetch', async () => {
    const { maxNetMs, calls } = stats();
    expect(maxNetMs).toBeGreaterThan(0);
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(null, { status: 204 })));
    const waited = await Promise.all(
      Array.from({ length: 8 }, async () => {
        const start = performance.now();
        await fetch('/api/ping');
        return performance.now() - start;
      }),
    );
    expect(Math.max(...waited)).toBeGreaterThanOrEqual(maxNetMs / 4);
    expect(stats().calls).toBe(calls + 8);
  });

  it('still delivers a failed answer, late', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    await expect(fetch('/api/ping')).rejects.toThrow('Failed to fetch');
  });
});
