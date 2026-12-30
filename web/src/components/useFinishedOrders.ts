import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  finishedOrders,
  nextAfter,
  withFinished,
  type FinishedOrder,
  type NextOrder,
  type ShownOrder,
} from '../game/buildQueue';
import { prefersReducedMotion } from '../game/motion';
import { gameNow } from '../game/serverTime';

/** How long a finished order stays (green, then folding away; BuildOrderLine.module.css). */
export const FINISH_MS = 1400;

/** When it begins to fold (55 % of the 1.3 s of `finish`): the next order grows into its place from then on. */
export const HOLD_MS = 715;

/**
 * A queue whose finished orders stay for a moment as "done" lines that fold away, and whose next
 * order slides into place, instead of the list jumping (motion). Cancelled orders
 * leave at once, as before; with reduced motion so do finished ones. `scope` (the village, the
 * building) starts afresh when it changes.
 */
export function useFinishedOrders<T extends { id: number; startAt?: string; endAt: string }>(
  scope: string | number,
  queue: readonly T[],
): ShownOrder<T>[] {
  const previous = useRef({ scope, queue });
  const [finished, setFinished] = useState<FinishedOrder<T>[]>([]);
  const [entering, setEntering] = useState<NextOrder | null>(null);
  const timers = useRef(new Set<number>());

  // before the browser paints: otherwise the finished order is gone for a frame (or the queue
  // shows "empty") before its folding line comes back
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { scope, queue };
    if (before.scope !== scope) {
      setFinished([]);
      setEntering(null);
      return;
    }
    if (before.queue === queue || prefersReducedMotion()) {
      return;
    }
    const done = finishedOrders(before.queue, queue, gameNow());
    if (done.length === 0) {
      return;
    }
    const next = nextAfter(before.queue, queue, done);
    setFinished((current) => [...current, ...done]);
    const after = (ms: number, action: () => void) => {
      const timer = window.setTimeout(() => {
        timers.current.delete(timer);
        action();
      }, ms);
      timers.current.add(timer);
    };
    if (next !== null) {
      setEntering(next);
      after(HOLD_MS, () => setEntering((current) => (current?.id === next.id ? { ...next, held: false } : current)));
    }
    after(FINISH_MS, () => {
      setFinished((current) => current.filter((item) => !done.includes(item)));
      setEntering((current) => (current?.id === next?.id ? null : current));
    });
  }, [scope, queue]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending) {
        window.clearTimeout(timer);
      }
      pending.clear();
    };
  }, []);

  return withFinished(queue, finished, entering);
}
