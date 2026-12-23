import { describe, expect, it } from 'vitest';
import type { TutorialStepKey } from '../api/queries/tutorial';
import { en } from '../i18n/en';
import { de } from '../i18n/de';
import { firstAttackIsSafe, resourceText, splitLines, tutorialPath, tutorialText } from './tutorial';

const KEYS: TutorialStepKey[] = [
  'WOODCUTTER',
  'HEADQUARTERS',
  'BARRACKS',
  'SPEARMEN',
  'MAP_BARBARIAN',
  'ATTACK',
  'REPORT',
  'SIMULATOR',
  'FARM_LIST',
  'MARKET',
  'GUILD',
  'TRUST',
  'ALLY',
  'LESSON_UNIT_LEVELS',
  'LESSON_CONQUEST',
  'LESSON_AUTOMATION',
  'LESSON_BANNER_HALL',
  'LESSON_WHAT_NOW',
];

describe('tutorialPath', () => {
  it('leads every step and lesson to the page it is about', () => {
    expect(tutorialPath('WOODCUTTER', 7)).toBe('/v/7/hq#WOODCUTTER');
    expect(tutorialPath('BARRACKS', 7)).toBe('/v/7/hq#BARRACKS');
    expect(tutorialPath('SPEARMEN', 7)).toBe('/v/7/recruit/barracks');
    expect(tutorialPath('MAP_BARBARIAN', 7)).toBe('/v/7/map');
    expect(tutorialPath('ATTACK', 7)).toBe('/v/7/rally');
    expect(tutorialPath('REPORT', 7)).toBe('/reports');
    expect(tutorialPath('SIMULATOR', 7)).toBe('/v/7/rally/simulator');
    expect(tutorialPath('FARM_LIST', 7)).toBe('/v/7/farm');
    expect(tutorialPath('GUILD', 7)).toBe('/guild');
    expect(tutorialPath('LESSON_UNIT_LEVELS', 7)).toBe('/v/7/smithy');
    expect(tutorialPath('LESSON_CONQUEST', 7)).toBe('/v/7/recruit/academy');
    expect(tutorialPath('LESSON_AUTOMATION', 7)).toBe('/v/7/automation');
    expect(tutorialPath('LESSON_BANNER_HALL', 7)).toBe('/v/7/banners');
    expect(tutorialPath('TRUST', 7)).toBe('/diplomacy');
    expect(tutorialPath('ALLY', 7)).toBe('/diplomacy');
    expect(tutorialPath('LESSON_WHAT_NOW', 7)).toBe('/v/7');
  });

  it('leads the map and the first attack to the barbarian village the server picked', () => {
    const target = { villageId: 42, x: 103, y: 98 };
    expect(tutorialPath('MAP_BARBARIAN', 7, target)).toContain('/v/7/map');
    expect(tutorialPath('MAP_BARBARIAN', 7, target)).toContain('103');
    const attack = tutorialPath('ATTACK', 7, target);
    expect(attack).toContain('/v/7/rally');
    expect(attack).toContain('SPEARMAN');
  });
});

describe('the first attack', () => {
  it('is promised only while the worst luck leaves some of the five spearmen', () => {
    expect(firstAttackIsSafe(0)).toBe(true);
    expect(firstAttackIsSafe(0.25)).toBe(true);
    expect(firstAttackIsSafe(0.57)).toBe(true); // 21.5 against 20: four fall, one comes back
    expect(firstAttackIsSafe(0.58)).toBe(false); // won, but nobody comes back
    expect(firstAttackIsSafe(0.6)).toBe(false); // 20 against 20: the defender wins
    expect(firstAttackIsSafe(1)).toBe(false);
  });

  it('says so in a world with much luck, and what it says otherwise stays', () => {
    const calm = { soloMode: false, luckRange: 0.25 };
    const wild = { soloMode: true, luckRange: 0.8 };
    for (const t of [en, de]) {
      expect(tutorialText(t, 'ATTACK', calm)).toEqual(t.tutorial.steps.ATTACK);
      expect(tutorialText(t, 'ATTACK', undefined)).toEqual(t.tutorial.steps.ATTACK);
      expect(tutorialText(t, 'ATTACK', wild).text).toBe(t.tutorial.attackByLuck);
      expect(tutorialText(t, 'GUILD', wild)).toEqual(t.tutorial.stepsSolo.GUILD);
    }
    expect(en.tutorial.target('1|2', true)).toContain('5 spearmen win there');
    expect(en.tutorial.target('1|2', false)).toContain('5 spearmen usually win there');
  });
});

describe('the tutorial texts', () => {
  it('have a title and a short text in both languages for every key', () => {
    for (const dictionary of [en, de]) {
      for (const key of KEYS) {
        const text = dictionary.tutorial.steps[key];
        expect(text.title.length).toBeGreaterThan(0);
        expect(text.text.length).toBeGreaterThan(0);
        // short: a card, not a page
        expect(text.text.length).toBeLessThan(260);
      }
      expect(Object.keys(dictionary.tutorial.steps).sort()).toEqual([...KEYS].sort());
    }
  });
});

describe('resourceText', () => {
  it('names the amounts above zero in the language', () => {
    expect(resourceText({ wood: 63, clay: 75, iron: 50 }, en, 'en')).toBe('63 Wood, 75 Clay, 50 Iron');
    expect(resourceText({ wood: 1200, clay: 0, iron: 5 }, de, 'de')).toBe('1.200 Holz, 5 Eisen');
    expect(resourceText({ wood: 0, clay: 0, iron: 0 }, en, 'en')).toBe('');
  });
});

describe('splitLines', () => {
  it('keeps the steps and the lessons apart, each in order', () => {
    const lines = splitLines([
      { key: 'WOODCUTTER', kind: 'STEP', status: 'DONE' },
      { key: 'LESSON_CONQUEST', kind: 'LESSON', status: 'OPEN' },
      { key: 'ATTACK', kind: 'STEP', status: 'OPEN' },
    ]);
    expect(lines.steps.map((line) => line.key)).toEqual(['WOODCUTTER', 'ATTACK']);
    expect(lines.lessons.map((line) => line.key)).toEqual(['LESSON_CONQUEST']);
  });
});
