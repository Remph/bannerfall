/** Where each visited page was scrolled to, by history entry; kept through a reload of the tab. */
const STORAGE_KEY = 'bannerfall.scrollPlaces';

/** More entries than anybody goes back. */
const MAX_PLACES = 100;

/** A page that never gets long enough (its rows are gone) is given up after this time. */
const GIVE_UP_MS = 5000;

const places = load();

function load(): Map<string, number> {
  try {
    const kept = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '[]') as [string, number][];
    // an address typed anew opens at its top, although the first page of a tab always has the same key
    const [opened] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    return new Map(opened?.type === 'navigate' ? kept.filter(([entry]) => !entry.startsWith('default ')) : kept);
  } catch {
    return new Map(); // storage blocked, or not ours
  }
}

export function savePlaces(): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...places]));
  } catch {
    // blocked: a reload starts at the top
  }
}

export function placeOf(entry: string): number | undefined {
  return places.get(entry);
}

export function rememberPlace(entry: string, y: number): void {
  places.delete(entry); // to the end: the oldest go first
  places.set(entry, Math.round(y));
  for (const oldest of places.keys()) {
    if (places.size <= MAX_PLACES) {
      break;
    }
    places.delete(oldest);
  }
}

/** Once there, the place is held this long: the header gets slim, and pictures and lists settle. */
const SETTLE_MS = 400;

/**
 * Scrolls to `y`, and again whenever the page changes its height until it is long enough and calm: a list
 * may be drawn a moment after its page. The player's own scrolling, tapping or typing ends it. Calls `done`
 * when it is over.
 */
export function returnTo(y: number, done: () => void): () => void {
  const root = document.documentElement;
  const own = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
  let settling = false;
  let timer = window.setTimeout(finish, GIVE_UP_MS);
  function scroll() {
    window.scrollTo({ top: y, left: 0, behavior: 'instant' });
    if (!settling && Math.abs(window.scrollY - y) < 2) {
      settling = true;
      window.clearTimeout(timer);
      timer = window.setTimeout(finish, SETTLE_MS);
      // the browser says so only a frame later: the header would show at its full height first
      window.dispatchEvent(new Event('scroll'));
    }
  }
  function stop() {
    observer?.disconnect();
    window.clearTimeout(timer);
    own.forEach((type) => window.removeEventListener(type, finish));
    delete root.dataset.returning;
  }
  function finish() {
    stop();
    done();
  }
  const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(scroll);
  observer?.observe(document.body);
  own.forEach((type) => window.addEventListener(type, finish, { passive: true }));
  root.dataset.returning = ''; // the header changes at once, and the browser does not move the page itself
  scroll();
  return stop;
}
