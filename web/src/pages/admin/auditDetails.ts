import type { AdminWorldSettings } from '../../api/queries/admin';
import { formatDateTime } from '../../game/format';
import type { Dictionary } from '../../i18n/en';
import type { Language } from '../../i18n/language';

type SettingName = Exclude<keyof AdminWorldSettings, 'phase' | 'setupDone' | 'opensAt' | 'endedAt' | 'nightZone'>;

/** The world settings by the names their rows on the admin page have; the type asks for every new one. */
export function settingNames(t: Dictionary): Record<SettingName, string> {
  const { rows, fields } = t.admin.worldTab;
  const { victory } = t.admin;
  const { host } = t.turn;
  return {
    name: rows.name,
    inviteCode: rows.inviteCode,
    villageNameLanguage: rows.villageNameLanguage,
    tutorialEnabled: rows.tutorial,
    soloMode: rows.solo,
    mode: t.worldInfo.mode,
    turnPace: host.pace,
    turnMinutes: host.minutes,
    turnHours: host.hours,
    turnLimit: host.limit,
    restStartHour: t.setup.restStartHour,
    restEndHour: t.setup.restEndHour,
    startLevel: rows.startLevel,
    speed: rows.speed,
    unitSpeed: rows.unitSpeed,
    beginnerProtectionHours: rows.beginnerProtectionHours,
    startResources: rows.startResources,
    buildQueueSize: t.admin.world.buildQueueSize,
    buildQueueMax: t.admin.world.buildQueueMax,
    recruitQueueSize: rows.recruitQueueSize,
    cancelWindowSeconds: t.admin.world.cancelWindowSeconds,
    mapSpread: rows.mapSpread,
    mapSize: rows.mapSize,
    nobleMaxDistance: rows.nobleMaxDistance,
    barbarianInitialCount: rows.barbarianInitialCount,
    barbariansPerNewPlayer: rows.barbariansPerNewPlayer,
    barbarianGrowthEnabled: rows.barbarianGrowth,
    barbarianWallsEnabled: rows.barbarianWalls,
    barbarianWallStartDays: fields.barbarianWallStartDays,
    barbarianWallMaxLevel: fields.barbarianWallMaxLevel,
    barbarianWallsRebuild: t.admin.barbarianWalls.barbarianWallsRebuild,
    npcLordCount: rows.npcLordCount,
    npcDifficulty: t.setup.difficulty,
    npcGuildsEnabled: rows.npcGuilds,
    npcGuildMaxMembers: fields.npcGuildMaxMembers,
    npcLearningEnabled: rows.npcLearning,
    npcBannersEnabled: rows.npcBanners,
    npcShipmentsEnabled: rows.npcShipments,
    npcThinkMinutes: rows.npcThinkMinutes,
    guildsEnabled: rows.guilds,
    guildMaxMembers: fields.guildMaxMembers,
    guildStartTogether: rows.guildStartTogether,
    guildBannersEnabled: rows.guildBanners,
    moraleEnabled: rows.morale,
    moraleFloor: fields.moraleFloor,
    nightBonusEnabled: rows.nightBonus,
    nightBonusStartHour: fields.nightBonusStartHour,
    nightBonusEndHour: fields.nightBonusEndHour,
    nightBonusFactor: fields.nightBonusFactor,
    unitLevelsEnabled: rows.unitLevels,
    archersEnabled: rows.archers,
    paladinMaxSlots: fields.paladinMaxSlots,
    paladinVillagesPerSlot: fields.paladinVillagesPerSlot,
    luckRange: rows.luckRange,
    bannersEnabled: rows.banners,
    bannerDropFactor: fields.bannerDropFactor,
    standardTheftEnabled: rows.standardTheft,
    noblePriceStep: rows.noblePrice,
    loyaltyRegenPerHour: rows.loyaltyRegenPerHour,
    marketExchangeRatio: rows.market,
    tradeMaxRatio: rows.tradeMaxRatio,
    automationVillages: rows.automation,
    victoryMode: rows.victory,
    dominationPercent: victory.dominationPercent,
    victoryHoldHours: victory.victoryHoldHours,
    keepCount: victory.keepCount,
    keepPercent: victory.keepPercent,
    endsAt: rows.endsAt,
  };
}

const INSTANT = /^\d{4}-\d\d-\d\dT\d\d:\d\d.*Z$/;

/** Actions whose details can carry the names of world settings or of the custom difficulty. */
const NAMES: Record<string, (t: Dictionary) => Record<string, string>> = {
  WORLD_SETTINGS: settingNames,
  WORLD_OPENING: settingNames,
  WORLD_END: settingNames,
  NPC_CUSTOM: (t) => t.admin.difficulty.custom,
  CHEAT_UNITS: (t) => t.units,
  CHEAT_RESOURCES: ({ resources: { wood, clay, iron } }) => ({ wood, clay, iron }),
  WORLD_CLOCK: (t) => ({ soloMode: t.setup.solo, speed: t.admin.worldTab.rows.speed }),
  TURN_CONTROL: ({ turn: { host } }) => ({
    pace: host.pace,
    minutes: host.minutes,
    hours: host.hours,
    limit: host.limit,
  }),
};

/**
 * The details of an audit row in one line: `Wood 1000 · Clay 0`, a settings change as
 * `World speed 1 → 2`. A name or value the page has no words for stands as the server stored it
 * (no password is ever among them).
 */
export function auditDetails(
  action: string,
  details: Record<string, unknown>,
  t: Dictionary,
  language: Language,
): string {
  const names = { ...t.admin.audit.details, ...NAMES[action]?.(t) };
  const words: Record<string, string> = {
    ...t.admin.audit.values,
    ...t.admin.difficulty.names,
    ...t.admin.lords.personalities,
    ...t.admin.lords.variants,
    ...t.worldInfo.mapSpreads,
    ...t.setup.startLevels,
    ...t.setup.victoryModes,
    ...t.turn.host.paces,
    ...t.banners.types,
    ...Object.fromEntries(Object.entries(t.achievements.items).map(([key, item]) => [key, item.name])),
  };
  // what the host or a player wrote is never looked up: a player may be called "OPEN"
  const written = new Set(['name', 'text', 'reason', 'inviteCode', 'seedCode', 'banner']);
  if (action === 'NPC_GUILD') {
    written.add('from').add('to');
  }

  const show = (value: unknown, own: boolean): string => {
    if (value === null || value === undefined || value === '') {
      return '–';
    }
    if (typeof value === 'boolean') {
      return value ? t.worldInfo.yes : t.worldInfo.no;
    }
    if (Array.isArray(value)) {
      return value.map((entry) => show(entry, own)).join(', ');
    }
    if (typeof value === 'object') {
      return JSON.stringify(value);
    }
    const stored = String(value as string | number);
    if (own) {
      return stored;
    }
    return INSTANT.test(stored) ? formatDateTime(Date.parse(stored), language) : (words[stored] ?? stored);
  };
  // the changes of a setting are stored as [before, after]
  const isChange = (value: unknown): value is [unknown, unknown] => Array.isArray(value) && value.length === 2;

  return Object.entries(details)
    .map(([key, value]) => {
      const own = written.has(key);
      const text = isChange(value) ? `${show(value[0], own)} → ${show(value[1], own)}` : show(value, own);
      return `${names[key] ?? key} ${text}`;
    })
    .join(' · ');
}
