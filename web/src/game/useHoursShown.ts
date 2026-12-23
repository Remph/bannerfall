import { useSyncExternalStore } from 'react';
import { areHoursShown, subscribeToHours } from './turnTime';

/** Whether the hours are shown, for components (in a file of its own as useServerTime.ts is). */
export function useHoursShown(): boolean {
  return useSyncExternalStore(subscribeToHours, areHoursShown);
}
