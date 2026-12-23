import type { TutorialStepKey, TutorialStepLine } from '../api/queries/tutorial';
import type { Dictionary } from '../i18n/en';
import type { Language } from '../i18n/language';
import { bannersPath } from '../pages/banners/bannerPaths';
import { mapPath, rallyPath, rallySupportPath } from '../pages/rally/rallyPaths';
import { recruitPath } from '../pages/recruit/recruitPaths';
import type { Coords } from './coords';
import { formatNumber } from './format';

/** How many spearmen the tutorial asks for (server: TutorialRules.SPEARMEN_ASKED). */
export const TUTORIAL_SPEARMEN = 5;

/**
 * Where a step's "Show me" leads (the page the step is about). The Town Hall steps open the row of
 * their building; the first attack's steps open the barbarian village the
 * server picked (`target`: the nearest one without a wall), when there is one.
 */
export function tutorialPath(key: TutorialStepKey, villageId: number, target?: Coords | null): string {
  switch (key) {
    case 'WOODCUTTER':
    case 'HEADQUARTERS':
    case 'BARRACKS':
    case 'MARKET':
      return `/v/${villageId}/hq#${key}`;
    case 'SPEARMEN':
      return recruitPath(villageId, 'BARRACKS');
    case 'MAP_BARBARIAN':
      return target == null ? `/v/${villageId}/map` : mapPath(villageId, target);
    case 'ATTACK':
      return target == null
        ? rallyPath(villageId)
        : rallySupportPath(villageId, target, { SPEARMAN: TUTORIAL_SPEARMEN });
    case 'REPORT':
      return '/reports';
    case 'SIMULATOR':
      return `/v/${villageId}/rally/simulator`;
    case 'FARM_LIST':
      return `/v/${villageId}/farm`;
    case 'GUILD':
      return '/guild';
    case 'TRUST':
    case 'ALLY':
      return '/diplomacy';
    case 'LESSON_WHAT_NOW':
      // the closing card links to the guide on bannerfall.de instead (TutorialCard)
      return `/v/${villageId}`;
    case 'LESSON_UNIT_LEVELS':
      return `/v/${villageId}/smithy`;
    case 'LESSON_CONQUEST':
      return recruitPath(villageId, 'ACADEMY');
    case 'LESSON_AUTOMATION':
      return `/v/${villageId}/automation`;
    case 'LESSON_BANNER_HALL':
      return bannersPath(villageId);
  }
}

/**
 * Whether the five spearmen of the first attack win at a village without a wall and come back even with
 * the world's worst luck (02-game-rules §8): their attack 10 each against the village's own defence of
 * 20. With a wide luck range they can all fall there, so the texts must not promise it.
 */
export function firstAttackIsSafe(luckRange: number): boolean {
  const attack = TUTORIAL_SPEARMEN * 10 * (1 - luckRange);
  const defence = 20;
  return attack > defence && Math.round(TUTORIAL_SPEARMEN * (defence / attack) ** 1.5) < TUTORIAL_SPEARMEN;
}

/** A step's title and text: a solo world and one with much luck say some of them their own way. */
export function tutorialText(
  t: Dictionary,
  key: TutorialStepKey,
  world: { soloMode: boolean; luckRange: number } | undefined,
): { title: string; text: string } {
  if (key === 'ATTACK' && world !== undefined && !firstAttackIsSafe(world.luckRange)) {
    return { ...t.tutorial.steps.ATTACK, text: t.tutorial.attackByLuck };
  }
  const own = world?.soloMode
    ? (t.tutorial.stepsSolo as Partial<Record<TutorialStepKey, { title: string; text: string }>>)[key]
    : undefined;
  return own ?? t.tutorial.steps[key];
}

/** "63 Wood, 75 Clay, 50 Iron": the amounts above 0, in the language's resource names. */
export function resourceText(
  amount: { wood: number; clay: number; iron: number },
  t: Dictionary,
  language: Language,
): string {
  const parts: string[] = [];
  for (const [value, name] of [
    [amount.wood, t.resources.wood],
    [amount.clay, t.resources.clay],
    [amount.iron, t.resources.iron],
  ] as const) {
    if (value > 0) {
      parts.push(`${formatNumber(value, language)} ${name}`);
    }
  }
  return parts.join(', ');
}

/**
 * The refunds of one answer as one toast's content: the amounts added up and
 * the first village that got something. A refund into a full warehouse arrives as 0 and adds
 * nothing; `villageId` stays undefined while nothing arrived at all.
 */
export function sumRefunds(
  refunds: readonly { villageId: number; amount: { wood: number; clay: number; iron: number } }[],
): {
  amount: { wood: number; clay: number; iron: number };
  villageId: number | undefined;
} {
  const amount = { wood: 0, clay: 0, iron: 0 };
  let villageId: number | undefined;
  for (const refund of refunds) {
    amount.wood += refund.amount.wood;
    amount.clay += refund.amount.clay;
    amount.iron += refund.amount.iron;
    if (villageId === undefined && refund.amount.wood + refund.amount.clay + refund.amount.iron > 0) {
      villageId = refund.villageId;
    }
  }
  return { amount, villageId };
}

/** The lines of the "All steps" sheet: first the steps, then the lessons. */
export function splitLines(steps: TutorialStepLine[]): { steps: TutorialStepLine[]; lessons: TutorialStepLine[] } {
  return {
    steps: steps.filter((line) => line.kind === 'STEP'),
    lessons: steps.filter((line) => line.kind === 'LESSON'),
  };
}
