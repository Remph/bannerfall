import type { World } from '../../api/queries/world';
import { formatDateTime, formatDecimal, formatFactor, formatNumber, formatRatio, formatShare } from '../../game/format';
import { formatNightHours } from '../../game/nightBonus';
import { keepsNeeded } from '../../game/victory';
import type { Dictionary } from '../../i18n/en';
import type { Language } from '../../i18n/language';
import { hoursText } from '../turn/turnHours';

export interface WorldInfoRow {
  /** The fields of the world this row tells about. */
  of: readonly (keyof World)[];
  label: string;
  value: string;
}

/**
 * What GET /api/world has besides the settings. Every other field must have a row (worldInfoRows.test.ts),
 * so that a new setting is not forgotten here.
 */
export const notInWorldInfo: readonly (keyof World)[] = [
  'name',
  'version',
  'phase',
  'opensAt',
  'startedAt',
  'endedAt',
  'registeredPlayers',
  // the host's clock of a solo world has its own strip
  'pausedAt',
  'clockSpeed',
];

/**
 * The world settings every player may see, as label and value. A rule that needs another one (guild banners
 * without guilds) reads "no" while that one is off, whatever its own switch says: it has no effect then.
 */
export function worldInfoRows(world: World, t: Dictionary, language: Language): WorldInfoRow[] {
  const labels = t.worldInfo;
  const { turn } = world;
  const rows: [of: WorldInfoRow['of'], label: string, value: string][] = [
    [
      ['mode', 'soloMode'],
      labels.mode,
      world.mode === 'BLITZ'
        ? labels.modeBlitz
        : world.mode === 'TURNS'
          ? labels.modeTurns
          : world.soloMode
            ? labels.modeSolo
            : labels.modeStandard,
    ],
    ...(world.mode === 'BLITZ'
      ? [
          [
            ['rest'],
            labels.rest,
            world.rest == null ? labels.no : labels.restValue(formatNightHours(world.rest)),
          ] satisfies [WorldInfoRow['of'], string, string],
        ]
      : []),
    ...(turn == null
      ? []
      : [
          [
            ['turn'],
            labels.turnPace,
            turn.pace === 'TABLE'
              ? labels.turnPaceTable(turn.minutes)
              : labels.turnPaceDaily(hoursText(turn.hours, t.turn.host.and)),
          ] satisfies [WorldInfoRow['of'], string, string],
        ]),
    // how the world is won and when it ends come first
    [
      ['victoryMode', 'dominationPercent', 'victoryHoldHours', 'keepCount', 'keepPercent'],
      labels.victory,
      victoryValue(world, labels),
    ],
    [
      ['endsAt'],
      labels.endsAt,
      turn?.limit != null
        ? labels.turnLimitValue(turn.limit)
        : world.endsAt == null
          ? labels.endsAtNone
          : formatDateTime(Date.parse(world.endsAt), language),
    ],
    [['speed'], labels.speed, `× ${formatDecimal(world.speed, language)}`],
    [['unitSpeed'], labels.unitSpeed, `× ${formatDecimal(world.unitSpeed, language)}`],
    [['mapSize'], labels.mapSize, labels.mapSizeValue(world.mapSize)],
    [
      ['mapSpread'],
      labels.mapSpread,
      labels.mapSpreadValue(labels.mapSpreads[world.mapSpread], labels.mapSpreadDistances[world.mapSpread]),
    ],
    world.startLevel === 'TOWN'
      ? [['startLevel'], labels.startLevel, labels.startTown]
      : [
          ['startLevel', 'startResources'],
          labels.startResources,
          labels.startResourcesValue(formatNumber(world.startResources, language)),
        ],
    [
      ['beginnerProtectionHours'],
      labels.beginnerProtection,
      labels.beginnerProtectionValue(world.beginnerProtectionHours),
    ],
    [['nobleMaxDistance'], labels.nobleMaxDistance, labels.nobleMaxDistanceValue(world.nobleMaxDistance)],
    [
      ['loyaltyRegenPerHour'],
      labels.loyaltyRegen,
      labels.loyaltyRegenValue(formatDecimal(world.loyaltyRegenPerHour * t.resources.rateHours, language)),
    ],
    [['luckRange'], labels.luck, labels.luckValue(formatShare(world.luckRange * 100, language))],
    [
      ['buildQueueSize', 'buildQueueMax'],
      labels.buildQueue,
      labels.buildQueueValue(world.buildQueueSize, world.buildQueueMax),
    ],
    [['recruitQueueSize'], labels.recruitQueue, labels.recruitQueueValue(world.recruitQueueSize)],
    [
      ['cancelWindowSeconds'],
      labels.cancelWindow,
      labels.cancelWindowValue(formatNumber(Math.round(world.cancelWindowSeconds / 60), language)),
    ],
    [['barbarianGrowthEnabled'], labels.barbarianGrowth, world.barbarianGrowthEnabled ? labels.yes : labels.no],
    [
      ['barbarianWallsEnabled', 'barbarianWallStartDays', 'barbarianWallMaxLevel', 'barbarianWallsRebuild'],
      labels.barbarianWalls,
      world.barbarianWallsEnabled
        ? labels.barbarianWallsValue(
            world.barbarianWallStartDays,
            world.barbarianWallMaxLevel,
            world.barbarianWallsRebuild,
            world.mode === 'BLITZ',
          )
        : labels.no,
    ],
    [
      ['npcLordCount', 'npcDifficulty'],
      labels.npcLords,
      labels.npcLordsValue(world.npcLordCount, t.admin.difficulty.names[world.npcDifficulty]),
    ],
    [
      ['npcGuildsEnabled', 'npcGuildMaxMembers'],
      t.setup.npcGuilds,
      world.guildsEnabled && world.npcGuildsEnabled ? labels.npcGuildsValue(world.npcGuildMaxMembers) : labels.no,
    ],
    [['tradeMaxRatio'], labels.marketRatio, labels.marketRatioValue(formatDecimal(world.tradeMaxRatio, language))],
    [
      ['marketExchangeRatio'],
      labels.marketExchange,
      world.marketExchangeRatio > 0
        ? labels.marketExchangeValue(formatRatio(world.marketExchangeRatio, language))
        : labels.no,
    ],
    [
      ['guildsEnabled', 'guildMaxMembers', 'guildStartTogether'],
      labels.guilds,
      world.guildsEnabled ? labels.guildsValue(world.guildMaxMembers, world.guildStartTogether) : labels.no,
    ],
    [
      ['guildBannersEnabled'],
      t.admin.worldTab.rows.guildBanners,
      world.guildsEnabled && world.guildBannersEnabled ? labels.yes : labels.no,
    ],
    [['unitLevelsEnabled'], labels.unitLevels, world.unitLevelsEnabled ? labels.unitLevelsValue : labels.no],
    [['archersEnabled'], labels.archers, world.archersEnabled ? labels.archersValue : labels.no],
    [
      ['paladinVillagesPerSlot', 'paladinMaxSlots'],
      labels.paladin,
      world.paladinMaxSlots > 0 ? labels.paladinValue(world.paladinVillagesPerSlot, world.paladinMaxSlots) : labels.no,
    ],
    [
      ['bannersEnabled', 'bannerDropFactor'],
      labels.banners,
      !world.bannersEnabled
        ? labels.no
        : world.bannerDropFactor === 1
          ? labels.bannersValue
          : labels.bannersValueDrops(formatFactor(world.bannerDropFactor, language)),
    ],
    [
      ['standardTheftEnabled'],
      t.setup.standardTheft,
      world.bannersEnabled && world.standardTheftEnabled ? t.setup.standardTheftHint : labels.no,
    ],
    [
      ['noblePriceStep'],
      labels.noblePrice,
      world.noblePriceStep > 0
        ? labels.noblePriceValue(formatFactor(world.noblePriceStep * 100, language))
        : labels.noblePriceFlat,
    ],
    [
      ['nightBonus'],
      labels.nightBonus,
      world.nightBonus == null
        ? labels.no
        : labels.nightBonusValue(formatNightHours(world.nightBonus), formatFactor(world.nightBonus.factor, language)),
    ],
    [
      ['moraleFloor'],
      labels.morale,
      world.moraleFloor == null ? labels.no : labels.moraleValue(formatShare(world.moraleFloor, language)),
    ],
  ];
  return rows.map(([of, label, value]) => ({ of, label, value }));
}

/** "60% of all villages, held for 48 hours" (02-game-rules §22). */
function victoryValue(world: World, labels: Dictionary['worldInfo']): string {
  switch (world.victoryMode) {
    case 'DOMINATION':
      return labels.victoryDomination(world.dominationPercent, world.victoryHoldHours);
    case 'KEEPS':
      return labels.victoryKeeps(
        keepsNeeded(world.keepCount, world.keepPercent),
        world.keepCount,
        world.victoryHoldHours,
      );
    case 'NONE':
      return labels.victoryNone;
  }
}
