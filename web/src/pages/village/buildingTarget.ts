import { recruitingBuildings, type BuildingType } from '../../game/gameData';
import { bannersPath } from '../banners/bannerPaths';
import { marketPath } from '../market/marketPaths';
import { rallyPath } from '../rally/rallyPaths';
import { recruitPath } from '../recruit/recruitPaths';
import { smithyPath } from '../smithy/smithyPaths';
import { warehousePath } from '../warehouse/warehousePaths';

/**
 * Where a building's row on the village page leads: a built building with its own screen opens it
 * (`ownPage`), the Town Hall opens the Town Hall; everything else, and anything not built yet, shows its
 * place in the Town Hall, where it can be built.
 */
export function buildingTarget(
  villageId: number,
  type: BuildingType,
  level: number,
  bannersOn = true,
): { pathname: string; hash?: string } {
  if (type === 'HEADQUARTERS') {
    return { pathname: `/v/${villageId}/hq` };
  }
  return ownPage(villageId, type, level, bannersOn) ?? { pathname: `/v/${villageId}/hq`, hash: type };
}

/**
 * The page of its own a built building has besides the Town Hall: barracks, stable, workshop and academy
 * → recruiting, rally point, market, warehouse (stock and when each resource is full), smithy, Banner Hall.
 */
export function ownPage(
  villageId: number,
  type: BuildingType,
  level: number,
  bannersOn = true,
): { pathname: string } | undefined {
  if (level <= 0) {
    return undefined;
  }
  if (type === 'MARKET') {
    return { pathname: marketPath(villageId) };
  }
  if (type === 'RALLY_POINT') {
    return { pathname: rallyPath(villageId) };
  }
  if (type === 'WAREHOUSE') {
    return { pathname: warehousePath(villageId) };
  }
  if (type === 'SMITHY') {
    // What every unit can do and, with unit levels, the research
    return { pathname: smithyPath(villageId) };
  }
  if (type === 'BANNER_HALL' && bannersOn) {
    // The stash and the slot of this village; without banners it only trains the paladin,
    // so it opens its recruiting tab below
    return { pathname: bannersPath(villageId) };
  }
  const recruiting = recruitingBuildings.find((building) => building === type);
  return recruiting === undefined ? undefined : { pathname: recruitPath(villageId, recruiting) };
}
