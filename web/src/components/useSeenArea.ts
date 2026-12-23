import { useLayoutEffect, type RefObject } from 'react';

/**
 * Keeps a full-screen sheet in the part of the window that is really seen: `--seen-top` and
 * `--seen-height` on it follow the visual viewport. The phone's keyboard lies over the page and leaves
 * `100dvh` as it is, so the field at the lower end of the chat was hidden under it until the first word.
 */
export function useSeenArea(ref: RefObject<HTMLElement | null>, active: boolean): void {
  useLayoutEffect(() => {
    const element = ref.current;
    const seen = window.visualViewport;
    // null in browsers without it: the sheet keeps the window's height
    if (!active || element === null || seen == null) {
      return;
    }
    const follow = () => {
      // zoomed in with two fingers the player looks at a part of the sheet; its size stays
      if (seen.scale > 1.01) {
        return;
      }
      const height = `${seen.height}px`;
      const resized = element.style.getPropertyValue('--seen-height') !== height;
      element.style.setProperty('--seen-top', `${seen.offsetTop}px`);
      element.style.setProperty('--seen-height', height);
      const field = document.activeElement;
      if (resized && field instanceof HTMLElement && field !== element && element.contains(field)) {
        // a field further up in a sheet that scrolls (the plan editor)
        field.scrollIntoView?.({ block: 'nearest' });
      }
    };
    follow();
    seen.addEventListener('resize', follow);
    // the browser pushes the seen part down to show the field
    seen.addEventListener('scroll', follow);
    return () => {
      seen.removeEventListener('resize', follow);
      seen.removeEventListener('scroll', follow);
      element.style.removeProperty('--seen-top');
      element.style.removeProperty('--seen-height');
    };
  }, [ref, active]);
}
