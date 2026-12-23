import { Link } from 'react-router';
import { ApiError } from '../../api/errors';
import { useCurrentAccount } from '../../api/queries/auth';
import { LoadError } from '../../components/LoadError';
import { useT } from '../../i18n';
import styles from './VillagePage.module.css';

/**
 * A village screen that couldn't load its village: a foreign or unknown village gets a link to the
 * player's first one, anything else a retry button.
 */
export function VillageError({ title, error, onRetry }: { title?: string; error: Error; onRetry: () => void }) {
  const t = useT();
  const me = useCurrentAccount();
  const notFound = error instanceof ApiError && error.code === 'VILLAGE_NOT_FOUND';
  const first = me.villages[0];
  return (
    <LoadError title={title} error={error} onRetry={notFound ? undefined : onRetry}>
      {notFound && first !== undefined && (
        <Link viewTransition className={styles.link} to={`/v/${first.id}`}>
          {t.village.toFirstVillage}
        </Link>
      )}
    </LoadError>
  );
}
