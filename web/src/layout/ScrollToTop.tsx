import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';
import { opensAtTop } from './opensAtTop';
import { placeOf, rememberPlace, returnTo, savePlaces } from './scrollPlaces';

/**
 * Where a page starts. A link with `OPENS_AT_TOP` opens its page at the top, also when it points at the
 * page that is open (tapping the lit entry again). Back and forward return to where the page was
 * scrolled to; other links leave the window where it is. The browser's own way back is off: it scrolls
 * the old page before the new one is there, and gives up when a list is not drawn yet. Put it once in the
 * game frame.
 */
export function ScrollToTop() {
  const { key, pathname, state } = useLocation();
  const navigationType = useNavigationType();
  const wanted = opensAtTop(state);
  // with the path: every address typed into the tab has the key "default"
  const entry = `${key} ${pathname}`;
  const returning = useRef(false);

  useEffect(() => {
    window.history.scrollRestoration = 'manual';
    window.addEventListener('pagehide', savePlaces);
    return () => {
      window.history.scrollRestoration = 'auto';
      window.removeEventListener('pagehide', savePlaces);
    };
  }, []);

  // a layout effect: with a page change it runs before the new page's picture is taken
  useLayoutEffect(() => {
    const place = navigationType === 'POP' ? placeOf(entry) : undefined;
    let stop: (() => void) | undefined;
    if (place !== undefined && (place > 0 || window.scrollY > 0)) {
      returning.current = true;
      stop = returnTo(place, () => {
        returning.current = false;
      });
    } else if (wanted && navigationType !== 'POP') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      // the browser says so only a frame later: the slim header would grow in the middle of the page change
      window.dispatchEvent(new Event('scroll'));
    }
    const remember = () => {
      // on the way back a page that is still short would replace the place it is to return to
      if (!returning.current) {
        rememberPlace(entry, window.scrollY);
      }
    };
    remember();
    window.addEventListener('scroll', remember, { passive: true });
    return () => {
      stop?.();
      returning.current = false;
      window.removeEventListener('scroll', remember);
    };
  }, [entry, wanted, navigationType]);
  return null;
}
