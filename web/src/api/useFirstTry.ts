import type { UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';

/**
 * A page waits with its first picture for a part above others, so nothing is pushed down when the part
 * arrives. Only for the first try: a part that fails must not hold the page back, nor take it away
 * again when it is asked for once more.
 */
export function useFirstTry(...parts: Pick<UseQueryResult, 'isPending' | 'failureCount'>[]): boolean {
  const waiting = parts.some((part) => part.isPending && part.failureCount === 0);
  const [over, setOver] = useState(!waiting);
  if (!waiting && !over) {
    setOver(true);
  }
  return waiting && !over;
}
