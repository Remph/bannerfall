// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { placeOf, rememberPlace, returnTo } from './scrollPlaces';

/** A page of a changing height: it scrolls as far as it is long. */
let longest = 0;
let resized: () => void = () => {};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('scrollY', 0);
  vi.stubGlobal('scrollTo', ({ top }: { top: number }) => vi.stubGlobal('scrollY', Math.min(top, longest)));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {
        resized = () => {};
      }
    },
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('returnTo', () => {
  it('waits for a list that is drawn after its page', () => {
    longest = 275;
    const done = vi.fn();
    returnTo(1470, done);
    expect(window.scrollY).toBe(275);

    longest = 3000;
    resized();
    expect(window.scrollY).toBe(1470);
    vi.advanceTimersByTime(1000);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('holds the place while the header gets slim', () => {
    longest = 3000;
    returnTo(1470, vi.fn());
    vi.stubGlobal('scrollY', 1441);
    resized();
    expect(window.scrollY).toBe(1470);
  });

  it('leaves the page to the player at the first touch', () => {
    longest = 275;
    const done = vi.fn();
    returnTo(1470, done);
    window.dispatchEvent(new Event('touchstart'));
    longest = 3000;
    resized();
    expect(window.scrollY).toBe(275);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('gives up on a page that stays short', () => {
    longest = 275;
    const done = vi.fn();
    returnTo(1470, done);
    vi.advanceTimersByTime(6000);
    expect(done).toHaveBeenCalledTimes(1);
  });
});

it('keeps the places of the last hundred pages', () => {
  for (let i = 0; i < 101; i++) {
    rememberPlace(`page ${i}`, i);
  }
  expect(placeOf('page 0')).toBeUndefined();
  expect(placeOf('page 100')).toBe(100);
});
