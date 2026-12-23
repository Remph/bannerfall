import { useWorld, type World } from '../../api/queries/world';
import { useI18n } from '../../i18n';
import { LoadError } from '../../components/LoadError';
import styles from './Pregame.module.css';
import { worldInfoRows } from './worldInfoRows';

/** The world settings every player may see (pre-game page; the "World settings" sheet of the menu). */
export function WorldInfo() {
  const { t } = useI18n();
  const world = useWorld();
  if (world.isError) {
    return <LoadError error={world.error} onRetry={() => void world.refetch()} />;
  }
  if (world.data === undefined) {
    return <p>{t.common.loading}</p>;
  }
  return <WorldInfoList world={world.data} />;
}

function WorldInfoList({ world }: { world: World }) {
  const { t, language } = useI18n();
  return (
    <dl className={styles.facts}>
      {worldInfoRows(world, t, language).map(({ label, value }) => (
        <div key={label} className={styles.fact}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
