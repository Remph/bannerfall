import { createContext, useContext } from 'react';

/**
 * False while a world in turns has not got its clock and its texts yet (`WorldInTurns`): the page waits
 * that moment instead of showing dates that turn into turns.
 */
export const TurnsReadyContext = createContext(true);

export function useTurnsReady(): boolean {
  return useContext(TurnsReadyContext);
}
