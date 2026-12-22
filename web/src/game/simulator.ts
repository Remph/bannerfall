import type { BattleReport, ReportItem } from '../api/queries/reports';
import { tierOfEffect } from './banners';
import {
  isStandard,
  unitTypes,
  type BannerType,
  type BuildingType,
  type StandardType,
  type UnitType,
} from './gameData';
import { withoutZeros, type UnitMap } from './troops';
import { highestLevels, levelsForRequest, toLevelMap, type UnitLevelMap } from './unitLevels';
import { MIN_MORALE } from './morale';

/**
 * The attack simulator's form (02-game-rules §20) – pure. Everything is typed in or taken from
 * the player's own village or reports; the server runs the real battle code on it.
 */
export interface SimulatorForm {
  attacker: UnitMap;
  defender: UnitMap;
  /** The research level of each unit type per side; only matters in a world with unit levels. */
  attackerLevels: UnitLevelMap;
  defenderLevels: UnitLevelMap;
  /** The wall level before the battle. */
  wall: number;
  /** What the catapults aim at; the Town Hall like in a real attack. */
  catapultTarget: BuildingType;
  /** That building's level (the wall field counts when the wall is the target). */
  catapultTargetLevel: number;
  /** The village's loyalty before the battle; only matters with nobles. */
  loyalty: number;
  /** The War banner of the attacking village, at the tier it works at there; 0 = none. */
  warTier: number;
  /** The tier of the Bulwark banner in the target village; 0 = none. The hall caps it. */
  bulwarkTier: number;
  /** The target's Banner Hall: caps the Bulwark and the Oath, makes theft harder. */
  bannerHall: number;
  /** The Plunder banner of the attacking village, at the tier it works at there; 0 = none. */
  plunderTier: number;
  /** The tier of the Oath banner in the target village; 0 = none. The hall caps it. */
  oathTier: number;
  /**
   * 02-game-rules §21.18: the paladin standard the attack carries and its own tier (0 = none).
   * It works only with a paladin in the army, at most at his level.
   */
  attackerStandard: StandardType | null;
  attackerStandardTier: number;
  /** The standard of the defenders' paladin; it sleeps without a Banner Hall. */
  defenderStandard: StandardType | null;
  defenderStandardTier: number;
  /** 02-game-rules §8.1: the attack arrives during the night bonus; counts only in a world that has it. */
  night: boolean;
  /** 02-game-rules §8.2: the attacker's morale in percent, 30 to 100; counts only in a world that has it. */
  morale: number;
  /** 02-game-rules §16.4: the defender's guild banner level, 0 to 3; counts only in a world that has it. */
  guildBannerLevel: number;
}

export const emptyForm: SimulatorForm = {
  attacker: {},
  defender: {},
  attackerLevels: {},
  defenderLevels: {},
  wall: 0,
  catapultTarget: 'HEADQUARTERS',
  catapultTargetLevel: 0,
  loyalty: 100,
  warTier: 0,
  bulwarkTier: 0,
  bannerHall: 0,
  plunderTier: 0,
  oathTier: 0,
  attackerStandard: null,
  attackerStandardTier: 0,
  defenderStandard: null,
  defenderStandardTier: 0,
  night: false,
  morale: 100,
  guildBannerLevel: 0,
};

/** Whether the form holds a banner or standard number on the attacker's side. */
export function attackerBannerValues(form: SimulatorForm): boolean {
  return form.warTier > 0 || form.plunderTier > 0 || form.attackerStandard !== null;
}

/** Whether the form holds a banner, standard or Banner Hall number on the defender's side. */
export function defenderBannerValues(form: SimulatorForm): boolean {
  return form.bulwarkTier > 0 || form.oathTier > 0 || form.bannerHall > 0 || form.defenderStandard !== null;
}

/** Whether the attacker's folded inputs (morale; empty and 100 are full strength) differ from their defaults. */
export function attackerExtrasSet(form: SimulatorForm): boolean {
  return form.morale > 0 && form.morale < 100;
}

/** Whether the defender's folded inputs (night bonus, guild banner) differ from their defaults. */
export function defenderExtrasSet(form: SimulatorForm): boolean {
  return form.night || form.guildBannerLevel > 0;
}

/** The banner fields of the form; a village flies one banner, so each side has two that exclude each other. */
export type BannerTierField = 'warTier' | 'plunderTier' | 'bulwarkTier' | 'oathTier';

const otherBanner: Record<BannerTierField, BannerTierField> = {
  warTier: 'plunderTier',
  plunderTier: 'warTier',
  bulwarkTier: 'oathTier',
  oathTier: 'bulwarkTier',
};

/**
 * The form with one banner field set: a tier above 0 clears the side's other banner, as a village flies
 * only one (the server refuses War with Plunder and Bulwark with Oath).
 */
export function withBannerTier(form: SimulatorForm, field: BannerTierField, tier: number): SimulatorForm {
  return tier > 0 ? { ...form, [field]: tier, [otherBanner[field]]: 0 } : { ...form, [field]: tier };
}

/** The highest Banner Hall level and banner tier the simulator offers. */
export const MAX_BANNER_LEVEL = 3;

/** Per unit type, the same cap as the server's request (SimulatorRequest.MAX_UNITS). */
export const MAX_SIMULATED_UNITS = 1_000_000;
/** Above every building's maximum level; the server checks the exact one. */
export const MAX_SIMULATED_LEVEL = 30;

/** Each building's highest level, from GET …/buildings (game data: the same in every village). */
export function buildingMaxLevels(
  buildings: readonly { building: BuildingType; maxLevel: number }[] | undefined,
): Partial<Record<BuildingType, number>> {
  return Object.fromEntries((buildings ?? []).map(({ building, maxLevel }) => [building, maxLevel]));
}

/**
 * The highest level a level field takes for a building: its real maximum once the building list is
 * there (a higher one is refused with VALIDATION), MAX_SIMULATED_LEVEL until then; never more than
 * the simulator's own cap for the Banner Hall.
 */
export function simulatedMaxLevel(maxLevels: Partial<Record<BuildingType, number>>, type: BuildingType): number {
  const cap = type === 'BANNER_HALL' ? MAX_BANNER_LEVEL : MAX_SIMULATED_LEVEL;
  return Math.min(maxLevels[type] ?? cap, cap);
}

/** Another catapult target: the level typed for the previous one says nothing about this one. */
export function withCatapultTarget(form: SimulatorForm, catapultTarget: BuildingType): SimulatorForm {
  return catapultTarget === form.catapultTarget ? form : { ...form, catapultTarget, catapultTargetLevel: 0 };
}

/** The request body of POST /api/simulator. */
export interface SimulatorBody {
  attacker: Record<string, number>;
  defender: Record<string, number>;
  attackerLevels: Record<string, number> | null;
  defenderLevels: Record<string, number> | null;
  wall: number;
  catapultTarget: BuildingType | null;
  catapultTargetLevel: number | null;
  loyalty: number | null;
  warTier: number | null;
  bulwarkTier: number | null;
  bannerHall: number | null;
  plunderTier: number | null;
  oathTier: number | null;
  attackerStandard: StandardType | null;
  attackerStandardTier: number | null;
  defenderStandard: StandardType | null;
  defenderStandardTier: number | null;
  night: boolean | null;
  morale: number | null;
  guildBannerLevel: number | null;
}

export function hasUnit(units: UnitMap, type: UnitType): boolean {
  return (units[type] ?? 0) > 0;
}

/**
 * The units a fill-in gave a side (own troops, this village, a report): a phone lists only these, the
 * rest behind "show all units". Null when there are none: an empty side keeps every
 * field.
 */
export function filledTypes(units: UnitMap | undefined): UnitType[] | null {
  const types = (Object.keys(units ?? {}) as UnitType[]).filter((type) => hasUnit(units ?? {}, type));
  return types.length === 0 ? null : types;
}

/** The request for a form: only what the battle uses is sent, the rest stays null. */
export function toRequest(form: SimulatorForm): SimulatorBody {
  const catapults = hasUnit(form.attacker, 'CATAPULT');
  return {
    attacker: withoutZeros(form.attacker) as Record<string, number>,
    defender: withoutZeros(form.defender) as Record<string, number>,
    // the server ignores them in a world without unit levels
    attackerLevels: levelsForRequest(form.attackerLevels),
    defenderLevels: levelsForRequest(form.defenderLevels),
    wall: form.wall,
    catapultTarget: catapults ? form.catapultTarget : null,
    // the wall's level is the wall field
    catapultTargetLevel: catapults && form.catapultTarget !== 'WALL' ? form.catapultTargetLevel : null,
    loyalty: hasUnit(form.attacker, 'NOBLE') ? form.loyalty : null,
    // the server ignores banners in a world that has them off
    warTier: form.warTier > 0 ? form.warTier : null,
    bulwarkTier: form.bulwarkTier > 0 ? form.bulwarkTier : null,
    bannerHall: form.bannerHall > 0 ? form.bannerHall : null,
    plunderTier: form.plunderTier > 0 ? form.plunderTier : null,
    oathTier: form.oathTier > 0 ? form.oathTier : null,
    // a standard only goes along with a paladin; the server checks that too
    ...standardOf('attacker', form.attackerStandard, form.attackerStandardTier, form.attacker),
    ...standardOf('defender', form.defenderStandard, form.defenderStandardTier, form.defender),
    // the server ignores it in a world without the night bonus
    night: form.night ? true : null,
    // full strength is the default; the server ignores it in a world without morale
    // an empty field (0) is full strength too; below the lowest the server takes counts as the lowest
    morale: form.morale > 0 && form.morale < 100 ? Math.max(MIN_MORALE, form.morale) : null,
    // the server ignores it in a world without guild banners
    guildBannerLevel: form.guildBannerLevel > 0 ? form.guildBannerLevel : null,
  };
}

function standardOf<Side extends 'attacker' | 'defender'>(
  side: Side,
  type: StandardType | null,
  tier: number,
  units: UnitMap,
): Record<`${Side}Standard`, StandardType | null> & Record<`${Side}StandardTier`, number | null> {
  const carried = type !== null && tier > 0 && hasUnit(units, 'PALADIN');
  return {
    [`${side}Standard`]: carried ? type : null,
    [`${side}StandardTier`]: carried ? tier : null,
  } as Record<`${Side}Standard`, StandardType | null> & Record<`${Side}StandardTier`, number | null>;
}

/** Whether the attack can be simulated: at least one attacking unit. */
export function canSimulate(form: SimulatorForm): boolean {
  return unitTypes.some((type) => hasUnit(form.attacker, type));
}

/** Server unit maps are keyed by plain strings; keep the unit types only. */
export function toUnitMap(units: Record<string, number>): UnitMap {
  return Object.fromEntries(unitTypes.flatMap((type) => (units[type] === undefined ? [] : [[type, units[type]]])));
}

/** A level from a server map keyed by plain strings. */
function levelOf(levels: Record<string, number> | null | undefined, type: BuildingType): number | undefined {
  return levels?.[type];
}

/** Only the types the picker can show are battle reports with numbers (not support, trade, conquest). */
export function isSimulatable(item: Pick<ReportItem, 'kind'>): boolean {
  return item.kind === 'ATTACK' || item.kind === 'DEFENSE' || item.kind === 'SCOUT';
}

/** How many of the newest reports the picker looks through (the API's largest page)... */
export const SIMULATOR_REPORT_LOOKBACK = 100;
/** ...and how many battle reports it offers of them. */
export const SIMULATOR_REPORT_CHOICES = 25;

/**
 * The newest battle reports of a list (newest first) for the picker. The list mixes in trade and
 * support reports, so the picker looks through more than it shows: a trader's newest 25 reports
 * may hold no battle at all.
 */
export function simulatableReports<T extends Pick<ReportItem, 'kind'>>(items: readonly T[]): T[] {
  return items.filter(isSimulatable).slice(0, SIMULATOR_REPORT_CHOICES);
}

/** A lost attack on a barbarian village: the report tells nothing of its defence. */
export function unknownBarbarian(battle: BattleReport): boolean {
  return battle.outcome !== 'SCOUTS_ONLY' && battle.defenderSide === null && battle.defender.playerId === null;
}

/**
 * The highest wall a barbarian village can have (02-game-rules §11): 0 to 2 at random from the spawn,
 * and with barbarian walls on up to the host's cap.
 */
export function worstBarbarianWall(world: { barbarianWallsEnabled: boolean; barbarianWallMaxLevel: number }): number {
  return Math.max(2, world.barbarianWallsEnabled ? world.barbarianWallMaxLevel : 0);
}

/**
 * What a battle report fills into the form, as it was before that battle. Parts the report doesn't
 * know stay out, so the rest of the form is kept:
 * - the attacker only for a real attack (scouts-only reports are for the defender's side: a spy
 *   report is meant to be combined with the army the player types in or takes from his village),
 * - the defenders, the wall and the catapult target only if someone came back to tell (attacker's
 *   copy) – the wall also from a successful scouting, which sees the real building levels,
 * - the unit levels the units had in that battle (the defender's are the highest of its stacks,
 *   as the simulator knows one level per unit type),
 * - the loyalty before that battle, like everything else (the "after" of a conquering battle is 0,
 *   which would make any noble conquer),
 * - the banners: the War banner the attack took along, and the target's Bulwark and Banner
 *   Hall from a successful scouting (the hall from the scouted buildings); without a scouting, the
 *   Bulwark the defenders' copy names, in a hall just big enough for it. Turning the report's
 *   percent back into a tier needs the effect table (`effects`); without it they stay out. The Oath
 *   comes from a successful scouting only; a report never names the Plunder banner, so a War banner
 *   it names clears the Plunder field (one banner per village),
 * - the paladin standards: the one the attack carried, and the defenders' from a successful
 *   scouting or from the home stack of the defenders' copy, each at its own tier; "none" when the
 *   report shows that there was none,
 * - whether the battle had the night bonus, from a real attack only,
 * - the attacker's morale, likewise.
 */
export function reportToForm(
  battle: BattleReport,
  effects?: Partial<Record<BannerType, readonly number[]>>,
  barbarianWall?: number,
): Partial<SimulatorForm> {
  const form: Partial<SimulatorForm> = {};
  if (unknownBarbarian(battle) && barbarianWall !== undefined) {
    // nobody came back from a barbarian village: it has no troops, and the
    // wall is unknown, so the worst one it can have; the wall 0 of an empty form claimed a win
    form.defender = {};
    form.wall = barbarianWall;
  }
  if (battle.outcome !== 'SCOUTS_ONLY') {
    form.attacker = toUnitMap(battle.attackerUnits);
    form.attackerLevels = toLevelMap(battle.attackerLevels);
    form.night = battle.nightBonus != null;
    form.morale = battle.morale != null ? Math.round(battle.morale * 100) : 100;
  }
  const side = battle.defenderSide;
  if (side !== null) {
    form.defender = toUnitMap(side.units);
    // the defenders' copy has the levels per stack, the attacker's (upgraded scouts) the highest of each
    form.defenderLevels = highestLevels([
      ...side.stacks.map((stack) => toLevelMap(stack.levels)),
      toLevelMap(side.levels),
    ]);
    form.wall = levelOf(battle.scouting?.buildings, 'WALL') ?? side.wallBefore;
  }
  if (battle.catapultTarget !== null && battle.outcome !== 'SCOUTS_ONLY') {
    form.catapultTarget = battle.catapultTarget;
    const scouted = levelOf(battle.scouting?.buildings, battle.catapultTarget);
    const known = side?.catapultLevelBefore ?? undefined;
    form.catapultTargetLevel = scouted ?? known ?? 0;
  } else if (battle.scouting?.buildings) {
    // a spy report: the Town Hall level is the default target's
    form.catapultTargetLevel = levelOf(battle.scouting.buildings, 'HEADQUARTERS') ?? 0;
  }
  if (battle.loyalty !== null) {
    form.loyalty = battle.loyalty.before;
  }
  if (battle.outcome !== 'SCOUTS_ONLY' && effects !== undefined) {
    form.warTier = tierOfEffect(effects, 'WAR', battle.banners?.attackBonus);
    if (form.warTier > 0) {
      form.plunderTier = 0;
    }
  }
  const scouted = battle.scouting;
  if (scouted?.succeeded === true && scouted.buildings) {
    form.bannerHall = levelOf(scouted.buildings, 'BANNER_HALL') ?? 0;
    form.bulwarkTier = scouted.banner?.type === 'BULWARK' ? scouted.banner.tier : 0;
    form.oathTier = scouted.banner?.type === 'OATH' ? scouted.banner.tier : 0;
  } else if (effects !== undefined && battle.banners?.defenceBonus != null) {
    const tier = tierOfEffect(effects, 'BULWARK', battle.banners.defenceBonus);
    form.bulwarkTier = tier;
    form.bannerHall = tier;
    if (tier > 0) {
      form.oathTier = 0;
    }
  } else if (effects !== undefined && (battle.defenderSide?.stacks.length ?? 0) > 0) {
    // the defenders' copy (only it has the stacks) names a Bulwark whenever one helped
    form.bulwarkTier = 0;
  }
  // the form keeps what a report leaves out, so a standard that wasn't there is taken out by name
  if (battle.outcome !== 'SCOUTS_ONLY') {
    const carried = standardIn(battle.banners?.attackStandard);
    form.attackerStandard = carried.type;
    form.attackerStandardTier = carried.tier;
  }
  const defended = defendersStandard(battle);
  if (defended !== undefined) {
    const known = standardIn(defended);
    form.defenderStandard = known.type;
    form.defenderStandardTier = known.tier;
  }
  return form;
}

type ReportedStandard = { type: BannerType; tier: number };

/** The form's two fields for a report's standard; "none" (null, 0) without one. */
function standardIn(reported: ReportedStandard | null | undefined): { type: StandardType | null; tier: number } {
  return reported != null && isStandard(reported.type)
    ? { type: reported.type, tier: reported.tier }
    : { type: null, tier: 0 };
}

/**
 * The defenders' standard as the report tells it: null when there was none, undefined when the
 * report can't know (a paladin stood there, but nobody saw what it carried).
 */
function defendersStandard(battle: BattleReport): ReportedStandard | null | undefined {
  const scouted = battle.scouting;
  // the defenders' copy says that the scouts got through, but not what they saw
  if (scouted?.succeeded === true && scouted.buildings) {
    return scouted.standard;
  }
  const side = battle.defenderSide;
  if (side === null) {
    return unknownBarbarian(battle) ? null : undefined;
  }
  const home = side.stacks[0];
  if (home !== undefined) {
    return home.standard;
  }
  return (side.units.PALADIN ?? 0) > 0 ? undefined : null;
}

/** The units of two stacks added: the village's own units plus the supports standing in it. */
export function sumUnits(...stacks: readonly UnitMap[]): UnitMap {
  const total: UnitMap = {};
  for (const stack of stacks) {
    for (const type of unitTypes) {
      const count = stack[type] ?? 0;
      if (count > 0) {
        total[type] = (total[type] ?? 0) + count;
      }
    }
  }
  return total;
}
