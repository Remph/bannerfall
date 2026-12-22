// Slow mode (`pnpm test:slow`): the same tests as `pnpm test`, with late `fetch` answers
// (src/testing/slowMode.ts), the files in random order, two workers and the "is it on" test.
// tools/slow-mode.sh runs it several times and names every test that failed at least once.
import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vite.config.ts';

// one seed for the delays and the order, so the seed a failing test prints replays both
const slowSeed = Number(process.env.SLOW_SEED ?? Math.floor(Math.random() * 2 ** 31));

export default mergeConfig(
  base,
  defineConfig({
    test: {
      include: ['src/**/*.{test,slowtest}.{ts,tsx}'],
      setupFiles: ['src/testing/slowMode.ts'],
      sequence: { shuffle: true, seed: slowSeed },
      maxWorkers: Number(process.env.SLOW_WORKERS ?? 2),
      retry: 0,
      provide: {
        slowNetMs: Number(process.env.SLOW_NET_MS ?? 150),
        slowSeed,
      },
    },
  }),
);
