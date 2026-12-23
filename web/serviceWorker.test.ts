import { createContext, runInContext } from 'node:vm';
import { build, type Rollup } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';
import { serviceWorkerBuild } from './vite.config.ts';

type Listener = (event: object) => void;

interface Shown {
  title: string;
  options: { body: string; tag: string; lang: string };
}

/** The built `/sw.js`, run with nothing but what a browser gives a worker: no `process`, no `window`. */
function runWorker(code: string) {
  const listeners = new Map<string, Listener>();
  const shown: Shown[] = [];
  const scope: Record<string, unknown> = {
    URL,
    setTimeout,
    clearTimeout,
    location: { origin: 'https://play.example.com' },
    clients: { matchAll: () => Promise.resolve([]), claim: () => Promise.resolve() },
    registration: {
      showNotification: (title: string, options: Shown['options']) => {
        shown.push({ title, options });
        return Promise.resolve();
      },
    },
    skipWaiting: () => Promise.resolve(),
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
  };
  scope.self = scope;
  runInContext(code, createContext(scope));

  async function send(type: string, event: object = {}): Promise<void> {
    let work: Promise<unknown> = Promise.resolve();
    listeners.get(type)?.({ ...event, waitUntil: (promise: Promise<unknown>) => (work = promise) });
    await work;
  }
  return { listeners, shown, send };
}

/** The sources alone don't show it: a package that only runs in a page breaks the built script. */
describe('the built service worker', () => {
  let code = '';

  beforeAll(async () => {
    const result = await build(serviceWorkerBuild('dist', false));
    code = ((Array.isArray(result) ? result[0] : result) as Rollup.RollupOutput).output[0].code;
  }, 60_000);

  it('starts and listens', async () => {
    const worker = runWorker(code);
    expect([...worker.listeners.keys()].sort()).toEqual(['activate', 'install', 'notificationclick', 'push']);
    await worker.send('install');
    await worker.send('activate');
  });

  it.each([
    ['en', 'Notifications'],
    ['de', 'Benachrichtigungen'],
  ])('shows a push in the language of its device (%s)', async (lang, word) => {
    const worker = runWorker(code);
    await worker.send('push', { data: { json: () => ({ world: 'Greenvale', lang, test: true }) } });
    expect(worker.shown).toHaveLength(1);
    expect(worker.shown[0]).toMatchObject({ title: 'Greenvale', options: { lang, tag: 'test' } });
    expect(worker.shown[0]?.options.body).toContain(word);
  });

  it('words an attack with its time, and a new turn', async () => {
    // the times are what brought a page's package in, and a test push has none
    const worker = runWorker(code);
    const village = { id: 7, name: 'Hilltop', x: 48, y: 52, playerId: 3, playerName: 'Nora' };
    const arriveAt = new Date(Date.now() + 3_600_000).toISOString();
    const attack = { type: 'INCOMING_ATTACK', targetVillageId: 7, sourceVillage: village, arriveAt };
    const pushes = [
      { event: attack, village, attacks: 2, firstArrival: arriveAt },
      { event: { type: 'TURN_DONE', turn: 14 } },
    ];
    for (const push of pushes) {
      await worker.send('push', { data: { json: () => ({ world: 'Greenvale', lang: 'en', ...push }) } });
    }
    expect(worker.shown.map(({ options }) => options.tag)).toEqual(['attack-7', 'turn']);
    expect(worker.shown[0]?.options.body).toMatch(/Hilltop.*\d:\d\d/);
    expect(worker.shown[1]?.options.body).toBe('Turn 15 begins.');
  });
});
