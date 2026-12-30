import { useEffect, useState, type ReactNode } from 'react';
import { prefersReducedMotion } from '../game/motion';
import styles from './FoldAway.module.css';

const FOLD_MS = 250;

/**
 * A notice that leaves by itself: when `children` becomes null, the last one closes in a quarter of a second
 * instead of letting the page under it jump up. Screen readers and taps no longer meet it.
 */
export function FoldAway({ children }: { children: ReactNode }) {
  const [last, setLast] = useState<ReactNode>(null);
  const [leaving, setLeaving] = useState(false);
  if (children !== null && last !== children) {
    setLast(children);
    setLeaving(false);
  } else if (children === null && last !== null && !leaving) {
    if (prefersReducedMotion()) {
      setLast(null);
    } else {
      setLeaving(true);
    }
  }
  useEffect(() => {
    if (!leaving) {
      return;
    }
    const timer = window.setTimeout(() => {
      setLast(null);
      setLeaving(false);
    }, FOLD_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  if (children !== null) {
    return children;
  }
  return leaving ? (
    <div className={styles.leaving} aria-hidden="true" inert>
      <div>{last}</div>
    </div>
  ) : null;
}
