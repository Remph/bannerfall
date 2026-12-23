import type { ReactNode } from 'react';
import { errorMessage } from '../api/errors';
import { useT } from '../i18n';
import { ActionsStayOn } from '../layout/ActionsStayOn';
import { Button } from './Button';
import { ErrorMessage } from './ErrorMessage';
import styles from './LoadError.module.css';

interface LoadErrorProps {
  /** The page's title, so the player knows where he is; left out where the page or its card still shows its own. */
  title?: string;
  error: unknown;
  /** Asks the server again; left out where that can't help (a player who doesn't exist). */
  onRetry?: () => void;
  /** Another way on than asking again. */
  children?: ReactNode;
}

/** What every page shows when its data didn't load: its title, what went wrong, and "Try again". */
export function LoadError({ title, error, onRetry, children }: LoadErrorProps) {
  const t = useT();
  return (
    <div className={styles.block}>
      {title !== undefined && <h1>{title}</h1>}
      <ErrorMessage>{errorMessage(t, error)}</ErrorMessage>
      {onRetry !== undefined && (
        // reading again changes nothing, so it stays on in an ended world
        <ActionsStayOn>
          <Button type="button" onClick={onRetry}>
            {t.common.retry}
          </Button>
        </ActionsStayOn>
      )}
      {children}
    </div>
  );
}
