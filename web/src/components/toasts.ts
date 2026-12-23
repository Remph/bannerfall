import { createContext, useContext } from 'react';
import type { IconName } from './Icon';

export type ToastTone = 'info' | 'success' | 'danger';

/** A short message at the edge of the screen; tapping it opens `to` when there is one. */
export interface ToastContent {
  /** The whole message as a sentence; a screen reader always hears this. */
  text: string;
  tone: ToastTone;
  /** The picture in the round sign; without it the tone's own. */
  sign?: IconName;
  /** An attack on the player: shown sorted in two lines instead of the sentence. */
  attack?: { title: string; attacker: string; arrival: string };
  to?: { pathname: string; hash?: string; search?: string };
}

/** Shows a toast for a few seconds (05-frontend §7); filled by <ToastProvider>. */
export type ShowToast = (toast: ToastContent) => void;

export const ToastContext = createContext<ShowToast | null>(null);

export function useShowToast(): ShowToast {
  const show = useContext(ToastContext);
  if (show === null) {
    throw new Error('useShowToast() must be used inside <ToastProvider>');
  }
  return show;
}

/** How long a toast stays: attacks longer, they matter most. */
export function toastDurationMs(toast: ToastContent): number {
  return toast.tone === 'danger' ? 12_000 : 6_000;
}

/** At most this many at once; a new one pushes the oldest out. */
export const MAX_TOASTS = 4;

/** The picture in the round sign of a message that names none. */
export const TONE_SIGNS: Record<ToastTone, IconName> = { info: 'info', success: 'check', danger: 'alert' };
