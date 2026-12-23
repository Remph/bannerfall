import type { Dictionary } from '../../i18n/en';
import { languageNames, type Language } from '../../i18n/language';
import { formatDateTime } from '../../game/format';
import { formatNightHours } from '../../game/nightBonus';
import { hoursText, parseTurnHours } from '../turn/turnHours';
import { hoursToTurns } from '../turn/turnTiming';
import type { SetupForm, SetupStep } from './setupPresets';

export interface SummaryRow {
  step: SetupStep;
  /** The settings this row tells about; none for the starting point. */
  of: readonly (keyof SetupForm)[];
  label: string;
  value: string;
}

/**
 * The settings the summary doesn't tell about. Every other one must have a row (setupSummary.test.ts),
 * so that a new setting is not forgotten here.
 */
export const notInSummary: readonly (keyof SetupForm)[] = [
  // no step of the wizard asks for them: a starting point or a seed code may set them, else they keep what the
  // world has, and the admin page changes them
  'luckRange',
  'loyaltyRegenPerHour',
  'buildQueueSize',
  'buildQueueMax',
  'recruitQueueSize',
  'cancelWindowSeconds',
  'tradeMaxRatio',
  'npcThinkMinutes',
  'npcLearningEnabled',
  'npcShipmentsEnabled',
  'guildBannersEnabled',
  'tutorialEnabled',
  'paladinVillagesPerSlot',
  'bannerDropFactor',
  'automationVillages',
  'barbarianWallStartDays',
  'barbarianWallMaxLevel',
  'barbarianWallsRebuild',
  'keepPercent',
  // its field stands right above the summary
  'opensAt',
];

/** What the wizard's last step says about the world, step by step, in the words of the steps. */
export function setupSummary(form: SetupForm, origin: string, t: Dictionary, language: Language): SummaryRow[] {
  const labels = t.setup;
  const blitz = form.mode === 'BLITZ';
  const turns = form.mode === 'TURNS';
  const onOff = (value: boolean) => (value ? labels.on : labels.off);
  const night = (from: string, to: string) => formatNightHours({ startHour: Number(from), endHour: Number(to) });
  const turnsText =
    form.turnPace === 'TABLE'
      ? labels.turnsAtTable(form.turnMinutes)
      : labels.turnsByDay(hoursText(parseTurnHours(form.turnHours) ?? [], t.turn.host.and));
  const row = (step: SetupStep, of: SummaryRow['of'], label: string, value: string): SummaryRow => ({
    step,
    of,
    label,
    value,
  });
  return [
    row('start', [], labels.steps.start, origin),

    row('basics', ['name'], labels.name, form.name),
    row('basics', ['inviteCode'], labels.inviteCode, form.inviteCode),
    row('basics', ['villageNameLanguage'], labels.villageNames, languageNames[villageNames[form.villageNameLanguage]]),
    row('basics', ['soloMode'], labels.solo, onOff(form.soloMode)),
    row('basics', ['mode'], labels.blitz, onOff(blitz)),
    row('basics', ['mode', 'turnPace', 'turnMinutes', 'turnHours'], labels.turns, turns ? turnsText : labels.off),

    row('pace', ['speed'], labels.speed, form.speed),
    row('pace', ['unitSpeed'], labels.unitSpeed, form.unitSpeed),
    ...(blitz
      ? [
          row(
            'pace',
            ['restStartHour', 'restEndHour'],
            t.worldInfo.rest,
            form.restStartHour === form.restEndHour ? labels.off : night(form.restStartHour, form.restEndHour),
          ),
        ]
      : []),
    row('pace', ['startLevel'], labels.startLevel, labels.startLevels[form.startLevel]),
    // a town brings its own resources
    ...(form.startLevel === 'VILLAGE'
      ? [row('pace', ['startResources'], labels.startResources, form.startResources)]
      : []),
    turns
      ? row('pace', ['beginnerProtectionHours'], labels.protectionTurns, hoursToTurns(form.beginnerProtectionHours))
      : row('pace', ['beginnerProtectionHours'], labels.protection, form.beginnerProtectionHours),

    row('map', ['mapSpread'], labels.mapSpread, t.worldInfo.mapSpreads[form.mapSpread]),
    row('map', ['mapSize'], labels.mapSize, `${form.mapSize} × ${form.mapSize}`),
    row('map', ['nobleMaxDistance'], labels.nobleMaxDistance, form.nobleMaxDistance),
    row('map', ['barbarianInitialCount'], labels.barbarians, form.barbarianInitialCount),
    row('map', ['barbariansPerNewPlayer'], t.admin.worldTab.rows.barbariansPerNewPlayer, form.barbariansPerNewPlayer),
    row('map', ['barbarianGrowthEnabled'], labels.barbarianGrowth, onOff(form.barbarianGrowthEnabled)),
    row('map', ['barbarianWallsEnabled'], labels.barbarianWalls, onOff(form.barbarianWallsEnabled)),
    row(
      'map',
      ['npcLordCount', 'npcDifficulty'],
      labels.lords,
      `${form.npcLordCount} · ${labels.difficultyNames[form.npcDifficulty]}`,
    ),
    row(
      'map',
      ['npcGuildsEnabled', 'npcGuildMaxMembers'],
      labels.npcGuilds,
      form.npcGuildsEnabled ? labels.upTo(form.npcGuildMaxMembers) : labels.off,
    ),
    row('map', ['npcBannersEnabled'], labels.npcBanners, onOff(form.npcBannersEnabled)),

    row(
      'rules',
      ['guildsEnabled', 'guildMaxMembers'],
      labels.guilds,
      form.guildsEnabled ? labels.upTo(form.guildMaxMembers) : labels.off,
    ),
    ...(form.guildsEnabled
      ? [row('rules', ['guildStartTogether'], labels.guildStartTogether, onOff(form.guildStartTogether))]
      : []),
    row(
      'rules',
      ['moraleEnabled', 'moraleFloor'],
      labels.morale,
      form.moraleEnabled ? labels.moraleValue(form.moraleFloor) : labels.off,
    ),
    row(
      'rules',
      ['noblePriceStep'],
      labels.noblePriceShort,
      Number(form.noblePriceStep) > 0
        ? labels.noblePriceValue(String(Math.round(Number(form.noblePriceStep) * 100)))
        : labels.off,
    ),
    row('rules', ['unitLevelsEnabled'], labels.unitLevels, onOff(form.unitLevelsEnabled)),
    row('rules', ['archersEnabled'], labels.archers, onOff(form.archersEnabled)),
    row('rules', ['paladinMaxSlots'], labels.paladin, onOff(Number(form.paladinMaxSlots) > 0)),
    row('rules', ['bannersEnabled'], labels.banners, onOff(form.bannersEnabled)),
    row('rules', ['standardTheftEnabled'], labels.standardTheft, onOff(form.standardTheftEnabled)),
    row(
      'rules',
      ['nightBonusEnabled', 'nightBonusStartHour', 'nightBonusEndHour', 'nightBonusFactor'],
      labels.nightBonus,
      form.nightBonusEnabled
        ? `${night(form.nightBonusStartHour, form.nightBonusEndHour)} · × ${form.nightBonusFactor}`
        : labels.off,
    ),
    row('rules', ['marketExchangeRatio'], labels.market, onOff(Number(form.marketExchangeRatio) > 0)),

    row('victory', ['victoryMode'], labels.victoryMode, labels.victoryModes[form.victoryMode]),
    ...(form.victoryMode === 'DOMINATION'
      ? [row('victory', ['dominationPercent'], labels.dominationPercent, form.dominationPercent)]
      : []),
    ...(form.victoryMode === 'KEEPS' ? [row('victory', ['keepCount'], labels.keepCount, form.keepCount)] : []),
    ...(form.victoryMode === 'NONE'
      ? []
      : [
          turns
            ? row('victory', ['victoryHoldHours'], labels.victoryHoldTurns, hoursToTurns(form.victoryHoldHours))
            : row('victory', ['victoryHoldHours'], labels.victoryHoldHours, form.victoryHoldHours),
        ]),
    turns
      ? row('victory', ['turnLimit'], t.turn.host.limit, form.turnLimit)
      : row(
          'victory',
          ['endsAt'],
          t.worldInfo.endsAt,
          form.endsAt === '' ? t.worldInfo.endsAtNone : formatDateTime(Date.parse(form.endsAt), language),
        ),
  ];
}

const villageNames = { EN: 'en', DE: 'de' } as const;
