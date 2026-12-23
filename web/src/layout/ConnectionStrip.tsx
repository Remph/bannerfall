import { useEffect, useState, useSyncExternalStore } from 'react';

import { useT } from '../i18n';
import { useRealtime } from '../realtime/context';
import styles from './ConnectionStrip.module.css';
import { useTurnRuns } from './worldEnd';

/** A short drop (a tunnel, a server restart) heals by itself and is not worth a word. */
const PATIENCE_MS = 10_000;

/**
 * A quiet strip once the live connection has been away for a while: what the page shows may be old, and
 * it says that the game keeps trying. Not while a turn runs, when the server may answer late. The time in the
 * background doesn't count: a phone cuts the connection there, and it is back a moment after the tab.
 */
export function ConnectionStrip() {
  const t = useT();
  const { connected } = useRealtime();
  const inFront = useInFront();
  const turnRuns = useTurnRuns();
  const [away, setAway] = useState(false);
  const counting = !connected && inFront;
  useEffect(() => {
    if (!counting) {
      return;
    }
    const timer = window.setTimeout(() => setAway(true), PATIENCE_MS);
    return () => {
      window.clearTimeout(timer);
      setAway(false);
    };
  }, [counting]);
  if (!away || turnRuns) {
    return null;
  }
  return (
    <aside className={styles.strip} role="status" aria-label={t.connection.label}>
      {t.connection.lost}
    </aside>
  );
}

function useInFront(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      document.addEventListener('visibilitychange', onChange);
      return () => document.removeEventListener('visibilitychange', onChange);
    },
    () => document.visibilityState !== 'hidden',
  );
}
