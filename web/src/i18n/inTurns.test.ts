import { describe, expect, it } from 'vitest';
import { de } from './de';
import { en } from './en';
import { inTurns } from './inTurns';
import { turnsDe } from './turns-de';
import { turnsEn } from './turns-en';

type Leaf = [path: string, value: unknown];

function leaves(node: unknown, path = ''): Leaf[] {
  return typeof node === 'object' && node !== null && !Array.isArray(node)
    ? Object.entries(node).flatMap(([key, value]) => leaves(value, path === '' ? key : `${path}.${key}`))
    : [[path, node]];
}

/** What a text says; of a function its source, words and all. */
const words = (value: unknown) => (typeof value === 'function' ? value.toString() : String(value));

/** Real hours and clocks, or words that only sound like it. */
const TELLS_TIME: Record<'en' | 'de', RegExp> = {
  en: /\b(hours?|minutes?|days?|daily|seconds?|o’clock|clock|today|tomorrow|yesterday|night|midnight)\b/i,
  de: /(\b(Stunden?|Minuten?|Tage?n?|täglich|Sekunden?|Uhr|heute|morgen|gestern|Nacht|nachts|Mitternacht)\b)/i,
};

/**
 * Texts that speak of time and are right in a world in turns as they are: the start of their path, and
 * why. A new text with an hour in it fails below until it is here or has its own words in `turns-en.ts`
 * and `turns-de.ts`.
 */
const RIGHT_AS_IT_IS: Record<string, string> = {
  'settings.themeModes': 'the look',
  'push.testSent': 'real seconds',
  'push.kind': 'the victory clock is a name',
  'push.worldEndInTurns': 'the victory clock is a name',
  'chronicle.gameDay': 'left out in a world in turns',
  'chronicle.showDay': 'gets the turn’s name',
  'chronicle.entry.victoryClock': 'a name',
  'pregame.': 'before the opening the real clock counts',
  'worldInfo.mode': 'says what the mode is',
  'worldInfo.turnPace': 'when a turn runs: real time',
  'worldInfo.rest': 'a Blitz',
  'worldInfo.nightBonus': 'a name',
  'smithy.': 'the speed of a unit, compared with the others',
  'rally.night': 'the bonus by its name',
  'simulator.night': 'the bonus by its name',
  'reports.': 'headings a world in turns replaces with the turn; the bonus by its name',
  'realtime.worldLastHour': 'never sent: no end date in a world in turns',
  'realtime.victoryClockStopped': 'a name',
  'farm.night': 'the bonus by its name',
  'messages.letters': 'a lord’s way of speaking',
  'diplomacy.': 'an age of days or a rate of the lords, whose day is a turn',
  'achievements.items.VETERAN': 'real days',
  'privacy.': 'real time',
  'errors.': 'waiting times of the server, or a Blitz',
  'turn.': 'written for this mode',
  'setup.': 'asked before the mode is stored; the turn fields have texts of their own',
  'admin.': 'the host’s settings, in hours on purpose where no turn field takes their place',
  'worldEnd.': 'real time',
  'restingBanner.': 'a Blitz',
  'village.tag': 'about changing it',
};

/** A time in turns is a phrase of its own ("next turn"): "at next turn", "um nächste Runde" is none. */
const AT_A_TIME: Record<'en' | 'de', RegExp> = {
  en: /\b(at|on|until|from|by|since) \$\{(when|time|until|date|at|end|ends|start)\w*\}/i,
  de: /\b(um|am|bis|ab|seit|vom) \$\{(when|time|until|date|at|end|ends|start)\w*\}/i,
};

/** Texts with such a word that are right as they are: the start of their path, and why. */
const NO_GAME_TIME: Record<string, string> = {
  'auth.bannedUntil': 'real time',
  'worldEnd.when': 'real time',
  'restingBanner.title': 'a Blitz',
  'turn.strip.': 'when a turn runs: real time',
  'pregame.': 'before the opening the real clock counts',
  'rally.cancelReturn': 'a world in turns has a sentence of its own',
  'realtime.worldLastHour': 'never sent: no end date in a world in turns',
  'diplomacy.goalEndDate': 'no end date in a world in turns',
  'diplomacy.orders.state.PLANNED': 'allies take orders only in a solo world, which is never in turns',
  'victory.end': 'the end date, or when the world ended: real time',
  'admin.worldEnd.status': 'no end date in a world in turns',
  'admin.players.bannedUntil': 'real time',
};

describe('the texts of a world in turns', () => {
  it('cover the same texts in both languages', () => {
    const paths = (over: unknown) =>
      leaves(over)
        .map(([path]) => path)
        .sort();
    // "Ankunft nächste Runde": the German sentence takes a turn as it is
    const rightInGerman = ['farm.sent', 'market.accepted', 'market.sent', 'rally.arrivesAt'];
    expect([...paths(turnsDe), ...rightInGerman].sort()).toEqual(paths(turnsEn));
  });

  it.each([
    ['en', en, turnsEn],
    ['de', de, turnsDe],
  ] as const)('replace only texts the dictionary has, with the same kind of value (%s)', (_, base, over) => {
    const known = new Map(leaves(base));
    for (const [path, value] of leaves(over)) {
      expect([path, typeof known.get(path)]).toEqual([path, typeof value]);
    }
  });

  it.each([
    ['en', en, turnsEn],
    ['de', de, turnsDe],
  ] as const)('leave no other text that speaks of hours (%s)', (language, base, over) => {
    const own = new Set(leaves(over).map(([path]) => path));
    const forgotten = leaves(base)
      .filter(([path, value]) => !own.has(path) && TELLS_TIME[language].test(words(value)))
      .filter(([path]) => !Object.keys(RIGHT_AS_IT_IS).some((start) => path.startsWith(start)))
      .map(([path, value]) => `${path}: ${words(value).slice(0, 120)}`);
    expect(forgotten).toEqual([]);
  });

  it.each([
    ['en', en, turnsEn],
    ['de', de, turnsDe],
  ] as const)('leave no other text that puts "at" or "until" before a game time (%s)', (language, base, over) => {
    const own = new Map(leaves(over));
    const forgotten = leaves(base)
      .map(([path, value]) => [path, own.get(path) ?? value] as const)
      .filter(([, value]) => typeof value === 'function' && AT_A_TIME[language].test(value.toString()))
      .filter(([path]) => !Object.keys(NO_GAME_TIME).some((start) => path.startsWith(start)))
      .map(([path, value]) => `${path}: ${words(value).slice(0, 160)}`);
    expect(forgotten).toEqual([]);
  });

  it('lie over the dictionary and leave the rest of a group as it was', () => {
    const texts = inTurns(en, turnsEn);
    expect(texts.rally.cancel).toBe('Take back');
    expect(texts.rally.title).toBe(en.rally.title);
    expect(texts.statistics.day).toBe('Turn');
    expect(en.rally.cancel).not.toBe('Take back'); // the base is untouched
  });

  it('put the turn into the sentence', () => {
    const texts = inTurns(en, turnsEn);
    expect(texts.rally.sent.ATTACK('Hilltop', 'next turn')).toBe(
      'Attack on Hilltop sent – it lands next turn. You can take it back until the turn runs.',
    );
    expect(texts.victory.ruleDomination(60, 48)).toContain('for 2 turns in a row');
    expect(inTurns(de, turnsDe).victory.ruleDomination(60, 48)).toContain('2 Runden');
  });

  it('tell a rate for the whole turn, number and words together', () => {
    for (const [base, over, words] of [
      [en, turnsEn, '+19,296\u00a0per turn'],
      [de, turnsDe, '+19,296\u00a0je Runde'],
    ] as const) {
      const { resources } = inTurns(base, over);
      expect([base.resources.rateHours, resources.rateHours]).toEqual([1, 24]);
      expect(resources.rate('19,296').replace(/\s/g, ' ')).toBe(words.replace(/\s/g, ' '));
    }
  });
});
