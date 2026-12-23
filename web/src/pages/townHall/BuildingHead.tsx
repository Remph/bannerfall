import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { BuildingInfo } from '../../api/queries/buildings';
import { Icon } from '../../components/Icon';
import { useWorld } from '../../api/queries/world';
import { useT } from '../../i18n';
import { ownPage } from '../village/buildingTarget';
import styles from './TownHallPage.module.css';

/**
 * Icon, name, level and – if upgrades or demolitions are queued – the level after them; the
 * info button is pinned to the end of the row. The name of a built building with a page of its own
 * (the Smithy, the Market …) leads there. Used by both sides of the Town Hall's switch.
 */
export function BuildingHead({
  villageId,
  info,
  infoButton,
}: {
  villageId: number;
  info: BuildingInfo;
  infoButton: ReactNode;
}) {
  const t = useT();
  const page = ownPage(villageId, info.building, info.level, useWorld().data?.bannersEnabled ?? true);
  const queued = info.queuedLevel !== info.level;
  return (
    <div className={styles.rowHead}>
      <span className={styles.icon}>
        <Icon name={info.building} />
      </span>
      <h3 className={styles.name}>
        {page === undefined ? (
          t.buildings[info.building]
        ) : (
          <Link className={styles.nameLink} to={page} viewTransition>
            {t.buildings[info.building]}
            <Icon name="chevronRight" />
          </Link>
        )}
      </h3>
      <span className={styles.levels}>
        {info.level === 0 ? (
          <span className={styles.badgeEmpty}>{t.village.notBuilt}</span>
        ) : (
          <span className={styles.badge}>{t.village.level(info.level)}</span>
        )}
        {queued && (
          <span className={styles.queued}>
            <span aria-hidden="true">{t.townHall.queuedLevel(info.queuedLevel)}</span>
            <span className="sr-only">{t.townHall.queuedLevelLong(info.queuedLevel)}</span>
          </span>
        )}
      </span>
      <span className={styles.info}>{infoButton}</span>
    </div>
  );
}
