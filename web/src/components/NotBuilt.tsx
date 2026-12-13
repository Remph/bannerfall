import { Link } from 'react-router';
import { useBuildings } from '../api/queries/buildings';
import type { BuildingType } from '../game/gameData';
import { useT } from '../i18n';
import styles from './NotBuilt.module.css';

interface NotBuiltProps {
  villageId: number;
  building: BuildingType;
  /** What the page needs the building for ("Research needs it."), after what it needs. */
  why?: string;
}

/**
 * The one "not built yet" block of every building page (newcomer review 2026-12, finding 06): the
 * building, what it still needs (queued levels count, as in the Town Hall) or that it can be built
 * now, and the link to its row in the Town Hall.
 */
export function NotBuilt({ villageId, building, why }: NotBuiltProps) {
  const t = useT();
  const info = useBuildings(villageId).data?.find((entry) => entry.building === building);
  const missing = info?.missing ?? [];
  const needs =
    info === undefined
      ? null
      : missing.length > 0
        ? t.notBuilt.needs(
            missing
              .map((requirement) => t.townHall.requirement(t.buildings[requirement.building], requirement.level))
              .join(', '),
          )
        : t.notBuilt.ready;
  return (
    <p className={styles.block}>
      <strong>{t.notBuilt.title(t.buildings[building])}</strong>
      {(needs !== null || why !== undefined) && <span>{[needs, why].filter(Boolean).join(' ')}</span>}
      <Link className={styles.link} to={{ pathname: `/v/${villageId}/hq`, hash: building }}>
        {missing.length > 0 ? t.notBuilt.see : t.notBuilt.build}
      </Link>
    </p>
  );
}
