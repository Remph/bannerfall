import { useLayoutEffect, useRef } from 'react';

/**
 * An open window (a sheet, a menu, the Now list, the panel on the map) takes one step in the browser's
 * history, so back closes it and leaves the page alone, on a phone as on a PC. The router never hears of
 * these steps: they carry the page's own address and router state plus the number of windows
 * (`windowSteps`), and `popstate` between them and their page is swallowed here.
 *
 * - Back: the top window closes.
 * - Closed any other way: its step is taken back a moment later.
 * - A link in a window: the new page takes the step's place, so back leads to the page, not to a step
 *   without a window.
 *   The address may have changed behind the window (the map writes its middle into it), so the page
 *   gets the address it was left with (`leftWith`).
 * - Another page: the windows of the page before close (`closeWindowsOfOtherPages`).
 */

/** What a history entry of a window carries besides the router's own state. */
interface EntryState {
  /** The router's position; a window's step shares it with its page. */
  idx?: number;
  key?: string;
  windowSteps?: number;
}

interface StandingWindow {
  close: () => void;
  /** The path it was opened on. */
  page: string;
}

interface Entry {
  state: EntryState | null;
  url: string;
}

/** A click that closes a window often changes the page as well: the new page then takes the step over. */
const SETTLE_MS = 50;

/** After this long a step back that never arrived is given up. */
const LEAVING_MS = 1000;

const standing: StandingWindow[] = [];
let installed = false;
/** The entry the browser is on, as it was after the last change. */
let here: Entry = { state: null, url: '' };
/** On the way back over the steps of closed windows; `overtaken`: a new page was opened meanwhile. */
let way: 'none' | 'back' | 'overtaken' | 'forth' = 'none';
/** By the router's position: the entry of a page that was left through a window's step. */
const leftWith = new Map<number, Entry>();
let settleTimer: number | undefined;
let wayTimer: number | undefined;

function readEntry(): Entry {
  return { state: window.history.state as EntryState | null, url: window.location.href };
}

function stepsOf(entry: Entry): number {
  return entry.state?.windowSteps ?? 0;
}

const nativePush = (state: unknown, url?: string | URL | null) =>
  History.prototype.pushState.call(window.history, state, '', url);
const nativeReplace = (state: unknown, url?: string | URL | null) =>
  History.prototype.replaceState.call(window.history, state, '', url);

/** Call it once, before the router is made: the router then changes the address through here. */
export function keepWindowSteps(): void {
  if (installed) {
    return;
  }
  installed = true;
  here = readEntry();
  window.history.pushState = (state: unknown, _unused: string, url?: string | URL | null) => {
    const next = (state as EntryState | null)?.idx ?? 0;
    for (const idx of leftWith.keys()) {
      if (idx >= next) {
        leftWith.delete(idx); // those pages are gone from the history
      }
    }
    if (stepsOf(here) > 0) {
      if (here.state?.idx !== undefined && here.state.idx < next) {
        leftWith.set(here.state.idx, here);
      }
      nativeReplace(state, url);
    } else {
      nativePush(state, url);
    }
    if (way === 'back') {
      way = 'overtaken';
    }
    here = readEntry();
    settle();
  };
  window.history.replaceState = (state: unknown, _unused: string, url?: string | URL | null) => {
    const steps = stepsOf(here);
    nativeReplace(steps > 0 ? { ...(state as EntryState | null), windowSteps: steps } : state, url);
    const from = new URL(here.url).pathname;
    here = readEntry();
    // a redirect (from "/" to the village) is not the player leaving: a window that has just opened by itself stays
    for (const each of standing) {
      if (each.page === from) {
        each.page = window.location.pathname;
      }
    }
  };
  // capture: before the router's own listener
  window.addEventListener('popstate', onPopState, { capture: true });
  // reloaded with a window open: the step is still there, the window is not
  settle();
}

function onPopState(event: PopStateEvent): void {
  const before = here;
  here = readEntry();
  const wasOn = way;
  setWay('none');
  takeAddressBack();
  if (wasOn === 'overtaken') {
    // the browser went back although a new page had been opened meanwhile: return to it
    event.stopImmediatePropagation();
    here = before;
    setWay('forth');
    window.history.go(1);
    return;
  }
  if (wasOn === 'forth') {
    event.stopImmediatePropagation();
    settle();
    return;
  }
  const samePage = here.state?.idx !== undefined && here.state.idx === before.state?.idx;
  if (samePage && (stepsOf(here) !== stepsOf(before) || here.url === before.url)) {
    event.stopImmediatePropagation();
    // what the router replaced while the window stood (`?summary=` taken out) counts for the page too
    if (here.url !== before.url || here.state?.key !== before.state?.key) {
      nativeReplace({ ...before.state, windowSteps: stepsOf(here) || undefined }, before.url);
      here = readEntry();
    }
    if (wasOn === 'none') {
      for (const each of standing.slice(stepsOf(here)).reverse()) {
        each.close();
      }
    }
  }
  settle();
}

/** Back on a page that was left through a window: before the router looks, it gets the address it had last. */
function takeAddressBack(): void {
  const idx = here.state?.idx;
  const left = idx === undefined ? undefined : leftWith.get(idx);
  if (idx === undefined || left === undefined) {
    return;
  }
  nativeReplace({ ...left.state, windowSteps: stepsOf(here) || undefined }, left.url);
  here = readEntry();
  if (stepsOf(here) === 0) {
    leftWith.delete(idx);
  }
}

function setWay(next: typeof way): void {
  way = next;
  window.clearTimeout(wayTimer);
  if (next !== 'none') {
    wayTimer = window.setTimeout(() => {
      way = 'none';
      settle();
    }, LEAVING_MS);
  }
}

function takeSteps(): void {
  while (way === 'none' && stepsOf(here) < standing.length) {
    nativePush({ ...here.state, windowSteps: stepsOf(here) + 1 });
    here = readEntry();
  }
}

/** As many steps as windows, once the click that changed them is over. */
function settle(): void {
  window.clearTimeout(settleTimer);
  settleTimer = window.setTimeout(() => {
    if (way !== 'none') {
      return;
    }
    const left = stepsOf(here) - standing.length;
    if (left > 0) {
      setWay('back');
      window.history.go(-left);
    } else {
      takeSteps();
    }
  }, SETTLE_MS);
}

/** After a page change: the windows of the page before close. */
export function closeWindowsOfOtherPages(): void {
  for (const each of standing.filter(({ page }) => page !== window.location.pathname).reverse()) {
    each.close();
  }
}

/** While `open`, the window has its step in the history, and `onClose` is called when the player goes back. */
export function useWindowStep(open: boolean, onClose: () => void): void {
  const latest = useRef(onClose);
  useLayoutEffect(() => {
    latest.current = onClose;
  });
  useLayoutEffect(() => {
    if (!open || !installed) {
      return;
    }
    const mine: StandingWindow = { close: () => latest.current(), page: window.location.pathname };
    standing.push(mine);
    takeSteps();
    return () => {
      standing.splice(standing.indexOf(mine), 1);
      settle();
    };
  }, [open]);
}
