// @vitest-environment jsdom
import type { QueryKey } from '@tanstack/react-query';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { api } from '../../api/client';
import { ApiError } from '../../api/errors';
import { chronicleQueryKey, replayPageQueryKey } from '../../api/queries/chronicle';
import { worldQueryKey } from '../../api/queries/world';
import { world } from '../../testing/fixtures';
import { chronicleFixture, replayPagesFixture } from '../../testing/chronicleFixture';
import { renderPage } from '../../testing/renderPage';
import { ChroniclePage } from './ChroniclePage';
import { PLAY_STEP_MS } from './ReplayMap';

let reducedMotion = false;
let get: MockInstance;

beforeAll(() => {
  // no canvas in jsdom: the replay then draws nothing; the page and its controls are tested here
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(prefers-reduced-motion: reduce)' && reducedMotion,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

beforeEach(() => {
  reducedMotion = false;
  get = vi.spyOn(api, 'GET').mockReturnValue(new Promise(() => {}) as never);
});

afterEach(() => {
  cleanup();
  get.mockRestore();
  vi.useRealTimers();
});

function open(language: 'en' | 'de' = 'en', pages = [0, 1], speed = 1) {
  return renderPage({
    path: '/chronicle',
    url: '/chronicle',
    element: <ChroniclePage />,
    data: [
      [chronicleQueryKey, chronicleFixture],
      [worldQueryKey, { ...world, speed }],
      ...pages.map((page): [QueryKey, unknown] => [
        replayPageQueryKey(page),
        { page, frames: replayPagesFixture[page] },
      ]),
    ],
    language,
  });
}

describe('ChroniclePage (2.1 I1)', () => {
  it('tells the turning points day by day, the reader’s own marked', () => {
    open();

    expect(screen.getByRole('heading', { level: 1, name: 'Chronicle' })).toBeTruthy();
    expect(screen.getByText(/The story of this world: 3 game days, ended on/)).toBeTruthy();
    expect(screen.queryByText(/A game day lasts/)).toBeNull();
    const timeline = screen.getByRole('region', { name: 'Turning points' });
    expect(
      within(timeline)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['Game day 1', 'Game day 2', 'Game day 3']);
    expect(within(timeline).getByText('Anna took Wulfsburg (5|5) from Boris.')).toBeTruthy();
    expect(within(timeline).getByText('It was the last village of Boris.')).toBeTruthy();
    expect(within(timeline).getByText('The world ended. Anna won.')).toBeTruthy();
  });

  it('says how long a game day is in a world that does not run at normal speed', () => {
    open('en', [0, 1], 3);
    expect(screen.getByText(/A game day lasts 8 hours here\./)).toBeTruthy();
    cleanup();
    open('de', [0, 1], 3);
    expect(screen.getByText(/Spieltag.* 8 Stunden/)).toBeTruthy();
  });

  it('opens the replay on the end and shows the day of a moment the player taps', () => {
    open();

    expect(screen.getByText('Game day 3 of 3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Anna took Wulfsburg/ }));
    expect(screen.getByText('Game day 2 of 3')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Anna took Wulfsburg/ }).getAttribute('aria-pressed')).toBe('true');
    // the legend counts the villages of that day: Anna holds all three after the conquest
    expect(screen.getByText('3 villages')).toBeTruthy();
  });

  it('scrolls the map back into view when a moment is picked below it (a phone), not when it is in view', () => {
    open();
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const column = screen
      .getByRole('region', { name: /Replay of who owned which village/ })
      .closest('[class*="mapColumn"]')!;
    expect(column).toBeTruthy();
    const place = (top: number) => vi.spyOn(column, 'getBoundingClientRect').mockReturnValue({ top } as DOMRect);

    place(-1200); // scrolled down the timeline: the map is above the screen
    fireEvent.click(screen.getByRole('button', { name: /Anna took Wulfsburg/ }));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo.mock.calls[0]![0]).toMatchObject({ top: window.scrollY - 1200 });

    place(20); // the PC's sticky column: in view, nothing moves
    fireEvent.click(screen.getByRole('button', { name: /The world ended/ }));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    scrollTo.mockRestore();
  });

  it('steps, slides and plays through the days', () => {
    vi.useFakeTimers();
    open();

    fireEvent.click(screen.getByRole('button', { name: 'Game day before' }));
    expect(screen.getByText('Game day 2 of 3')).toBeTruthy();
    fireEvent.change(screen.getByRole('slider', { name: 'Game day' }), { target: { value: '0' } });
    expect(screen.getByText('The opening')).toBeTruthy();
    // at the opening Anna and Boris hold one village each
    expect(screen.getAllByText('1 village')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    act(() => {
      vi.advanceTimersByTime(PLAY_STEP_MS);
    });
    expect(screen.getByText('Game day 1 of 3')).toBeTruthy();
    for (let step = 0; step < 3; step++) {
      act(() => {
        vi.advanceTimersByTime(PLAY_STEP_MS);
      });
    }
    expect(screen.getByText('Game day 3 of 3')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy(); // stopped on the last day
    expect(screen.getByRole('button', { name: 'Game day after' })).toHaveProperty('disabled', true);
  });

  it('loads the days it shows, keeps the map until they are there and plays on then', async () => {
    let answer: (value: unknown) => void = () => {};
    get.mockReturnValue(new Promise((resolve) => (answer = resolve)) as never);
    open('en', [1]);
    expect(get).not.toHaveBeenCalled(); // it opens on the last page alone
    expect(screen.getByText('3 villages')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Play' })); // from the start again
    expect(screen.getByText('The opening')).toBeTruthy();
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith('/api/chronicle/frames', { params: { query: { page: 0 } } });
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(screen.getByText('3 villages')).toBeTruthy(); // the picture before stays

    await act(async () => {
      answer({ data: { page: 0, frames: replayPagesFixture[0] }, response: new Response() });
    });
    expect(await screen.findAllByText('1 village')).toHaveLength(2);
    expect(screen.queryByText('Loading…')).toBeNull();
    expect(screen.getByText('The opening')).toBeTruthy(); // its time starts now
    expect(await screen.findByText('Game day 1 of 3', {}, { timeout: 3 * PLAY_STEP_MS })).toBeTruthy();
  });

  it('says when the days could not be loaded, and tries again', async () => {
    get.mockRejectedValue(new Error('down'));
    open('en', [1]);

    fireEvent.change(screen.getByRole('slider', { name: 'Game day' }), { target: { value: '0' } });
    const retry = await screen.findByRole('button', { name: 'Try again' });
    get.mockResolvedValue({ data: { page: 0, frames: replayPagesFixture[0] }, response: new Response() } as never);
    fireEvent.click(retry);
    expect(await screen.findAllByText('1 village')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('has no play button with reduced motion: the days are stepped by hand', () => {
    reducedMotion = true;
    open();

    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Game day before' })).toBeTruthy();
  });

  it('reads in German', () => {
    open('de');

    expect(screen.getByRole('heading', { level: 1, name: 'Chronik' })).toBeTruthy();
    expect(screen.getByText('Spieltag 3 von 3')).toBeTruthy();
    expect(screen.getByText('Die Welt endete. Anna siegte.')).toBeTruthy();
  });

  it('says when it opens while the world still runs, without an error or a button', async () => {
    get.mockRejectedValue(new ApiError(409, 'WORLD_NOT_ENDED', 'x'));
    renderPage({ path: '/chronicle', url: '/chronicle', element: <ChroniclePage />, data: [] });
    expect(await screen.findByText('The chronicle opens when the world ends.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
