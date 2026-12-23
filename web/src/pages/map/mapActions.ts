import type { Coords } from '../../game/coords';
import type { VillageKind } from '../../game/mapView';
import { farmPath } from '../farm/farmPaths';
import { marketPath } from '../market/marketPaths';
import { playerPath } from '../ranking/rankingPaths';
import { rallyPath } from '../rally/rallyPaths';

export type MapActionKey = 'open' | 'attack' | 'farm' | 'support' | 'sendResources' | 'profile' | 'order';

export interface MapAction {
  key: MapActionKey;
  /** Where the button leads. Missing = that screen doesn't exist yet, the button shows "coming soon". */
  to?: string;
}

/**
 * The buttons of the village panel (05-frontend §6), depending on whose village it is. Each
 * target screen has its link here: the rally point (attack and support open it from the current
 * village with the target filled in), the market ("Send resources" opens the market with the
 * target filled in), the owner's profile.
 */
export function mapActions(
  village: { id: number; playerId: number | null } & Coords,
  kind: VillageKind,
  currentVillageId: number,
): MapAction[] {
  const rally = rallyPath(currentVillageId, village);
  const market = marketPath(currentVillageId, village);
  const farm = farmPath(currentVillageId, village);
  const profile = village.playerId === null ? undefined : playerPath(village.playerId);
  switch (kind) {
    case 'own':
      // nobody supports or trades with the village they are sending from
      return village.id === currentVillageId
        ? [{ key: 'open', to: `/v/${village.id}` }]
        : [
            { key: 'open', to: `/v/${village.id}` },
            { key: 'support', to: rally },
            { key: 'sendResources', to: market },
          ];
    case 'mate':
    case 'player':
    case 'npc':
      return [
        { key: 'attack', to: rally },
        { key: 'farm', to: farm },
        { key: 'support', to: rally },
        { key: 'sendResources', to: market },
        { key: 'profile', to: profile },
      ];
    case 'barbarian':
      return [
        { key: 'attack', to: rally },
        { key: 'farm', to: farm },
      ];
  }
}

/** How the village's owner stands to the player, where that changes the order of the buttons. */
export type Stance = 'ally' | 'enemy' | 'neutral';

/**
 * The panel's buttons by weight: one lead (open an own village, attack any other), support
 * next to it (the farm list for barbarians), the rest as quiet links. An ally's village leads with
 * support, resources next to it, and the attack comes last; an enemy's has the order to the allies
 * beside the attack, if the player can give one.
 */
export function rankActions<T extends MapAction>(
  actions: T[],
  stance: Stance = 'neutral',
): { lead?: T; second?: T; quiet: T[] } {
  const find = (key: MapActionKey) => actions.find((action) => action.key === key);
  if (stance === 'ally') {
    const [lead, second, attack] = [find('support'), find('sendResources'), find('attack')];
    const rest = actions.filter((action) => action !== lead && action !== second && action !== attack);
    return { lead, second, quiet: attack === undefined ? rest : [...rest, attack] };
  }
  const order = find('order');
  if (stance === 'enemy' && order !== undefined) {
    const lead = find('attack');
    return { lead, second: order, quiet: actions.filter((action) => action !== lead && action !== order) };
  }
  const lead = actions.find((action) => action.key === 'open' || action.key === 'attack');
  const second =
    lead === undefined
      ? undefined
      : (actions.find((action) => action.key === 'support') ?? actions.find((action) => action.key === 'farm'));
  return { lead, second, quiet: actions.filter((action) => action !== lead && action !== second) };
}
