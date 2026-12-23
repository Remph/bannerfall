import { useLayoutEffect, useState, type RefObject } from 'react';

/**
 * Keeps what a small menu showed until its closing movement is over, so it closes the way it opened.
 * `value` is null while the menu is closed; `shown` is what to draw. The closing movement is a CSS animation on the
 * element of `ref`; without one (reduced motion turns it off, a test environment has none) the menu goes at once.
 */
export function useClosing<T>(
  value: T | null,
  ref: RefObject<HTMLElement | null>,
): { shown: T | null; closing: boolean } {
  const [last, setLast] = useState(value);
  if (value !== null && value !== last) {
    setLast(value);
  }
  const closing = value === null && last !== null;

  useLayoutEffect(() => {
    if (!closing) {
      return;
    }
    let current = true;
    const element = ref.current;
    const running = typeof element?.getAnimations === 'function' ? element.getAnimations() : [];
    if (running.length === 0) {
      setLast(null);
      return;
    }
    void Promise.all(running.map((animation) => animation.finished)).then(
      () => {
        if (current) {
          setLast(null);
        }
      },
      // cancelled: opened again
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [closing, ref]);

  return { shown: value ?? last, closing };
}
