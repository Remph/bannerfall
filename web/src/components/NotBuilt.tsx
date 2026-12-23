import { Link } from 'react-router';
import { useBuildings } from '../api/queries/buildings';
import type { BuildingType } from '../game/gameData';
import { useT } from '../i18n';
import { Message } from './Message';

interface NotBuiltProps {
  villageId: number;
  building: BuildingType;
  /** What the page needs the building for ("Research needs it."), after what it needs. */
  why?: string;
}

/**
 * The one "not built yet" block of every building page: the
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
    <Message
      sign="hammer"
      title={t.notBuilt.title(t.buildings[building])}
      text={[needs, why].filter(Boolean).join(' ')}
    >
      <Link viewTransition to={{ pathname: `/v/${villageId}/hq`, hash: building }}>
        {missing.length > 0 ? t.notBuilt.see : t.notBuilt.build}
      </Link>
    </Message>
  );
}
