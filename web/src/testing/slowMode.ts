// Slow mode for the web tests (`pnpm test:slow`, never part of `pnpm test`): the answers of a
// stubbed `fetch` arrive late, as they do from a slow server, so a click that races a reply or a
// read that races a write fails here instead of now and then on a slow machine. The stub still
// answers at once; only the news is held back, by a random time between 0 and SLOW_NET_MS
// (default 150 ms), drawn fresh for every call. HTTP answers may overtake each other for real, so
// every call gets its own delay. Waits of Testing Library (`waitFor`, `findBy…`) get twice their
// normal time: a slow but correct test is not a failure.
import { configure } from '@testing-library/dom';
import { beforeEach, inject, vi } from 'vitest';

declare module 'vitest' {
  export interface ProvidedContext {
    slowNetMs: number;
    slowSeed: number;
  }
}

// set by vitest.slow.config.ts from SLOW_NET_MS and SLOW_SEED
const maxNetMs = inject('slowNetMs');
const seed = inject('slowSeed');

/** mulberry32: small, seeded, good enough to spread delays (the seed replays a failure's delays). */
function seeded(start: number): () => number {
  let state = start >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = seeded(seed);
// taken before any test fakes the timers, so a delay still ends under `vi.useFakeTimers()`
const realSetTimeout = globalThis.setTimeout;

/**
 * What slow mode held back so far, on `globalThis` so that `slowModeIsOn.slowtest.ts` can read it
 * without importing (and so installing) this file itself.
 */
const slowModeStats = { maxNetMs, calls: 0, longestMs: 0 };
Object.assign(globalThis, { bannerfallSlowMode: slowModeStats });

function later<T>(answer: T): Promise<Awaited<T>> {
  const ms = random() * maxNetMs;
  slowModeStats.calls += 1;
  slowModeStats.longestMs = Math.max(slowModeStats.longestMs, ms);
  return Promise.resolve(answer).then(
    (value) => new Promise((resolve) => realSetTimeout(() => resolve(value), ms)),
    (error: unknown) => new Promise((_, reject) => realSetTimeout(() => reject(error), ms)),
  );
}

function slowFetch(fetch: (...args: unknown[]) => unknown) {
  return (...args: unknown[]) => later(fetch(...args));
}

// Every test stubs `fetch` through `vi.stubGlobal`, so that is the one place to wrap; a test that
// set `globalThis.fetch` directly would not be slowed (the "is it on" test would still pass, so
// keep to `vi.stubGlobal`).
const stubGlobal = vi.stubGlobal.bind(vi);
vi.stubGlobal = (name: string | symbol | number, value: unknown) =>
  stubGlobal(
    name,
    name === 'fetch' && typeof value === 'function' ? slowFetch(value as (...args: unknown[]) => unknown) : value,
  );

configure({ asyncUtilTimeout: 2000 });

beforeEach(({ onTestFailed }) => {
  onTestFailed(() => {
    console.log(`slow mode: seed ${seed} (replay with SLOW_SEED=${seed}), answers 0-${maxNetMs} ms`);
  });
});
