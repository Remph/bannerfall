import { useLayoutEffect, useRef } from 'react';

/**
 * Tells the lines that fold away or grow (`data-motion`) how high they were and will be, so both move by the
 * same amount in the same time and what is under the queue doesn't hop. The lines carry `data-order`.
 */
export function useLineHeights() {
  const list = useRef<HTMLOListElement>(null);
  const heights = useRef(new Map<string, number>());
  // every render: a line's height changes with its words, and the last one before a motion is the one to know
  useLayoutEffect(() => {
    for (const line of list.current?.querySelectorAll<HTMLElement>(':scope > [data-order]') ?? []) {
      const { order = '', motion } = line.dataset;
      if (motion === undefined) {
        heights.current.set(order, line.offsetHeight);
      } else if (line.style.getPropertyValue('--line-to') === '') {
        const from = heights.current.get(order) ?? 0;
        const to = line.offsetHeight;
        line.style.setProperty('--line-from', `${from}px`);
        line.style.setProperty('--line-to', `${motion === 'finished' ? Math.max(from, to) : to}px`);
        if (from === 0) {
          line.style.setProperty('--line-from-padding', '0px');
        }
      }
    }
  });
  return list;
}
