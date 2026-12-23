import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import { de } from '../i18n/de';
import { chronicleFixture, replayPagesFixture } from '../testing/chronicleFixture';
import {
  ABSENT,
  BARBARIAN,
  entriesByDay,
  entryText,
  frameForDay,
  gameDayText,
  legend,
  replayStates,
  sideCounts,
} from './chronicle';

describe('the chronicle (2.1 I1)', () => {
  it('builds each day of a page from its first frame and the changes', () => {
    const states = replayPagesFixture.map((frames) => replayStates(3, frames).map((state) => [...state]));
    expect(states).toEqual([
      [
        [0, 1, BARBARIAN],
        [0, 1, 0],
      ],
      [
        [0, 0, 0],
        [0, 0, 0],
      ],
    ]);
  });

  it('marks a village that is not there yet or is gone', () => {
    const frames = [
      { day: 0, at: '', changes: [0, 1] },
      { day: 1, at: '', changes: [1, 0, 0, -1] },
    ];
    expect(replayStates(3, frames).map((state) => [...state])).toEqual([
      [0, ABSENT, ABSENT],
      [ABSENT, BARBARIAN, ABSENT],
    ]);
  });

  it('counts the sides, the most first, and keeps the own side in the legend', () => {
    const state = Int32Array.from([1, 1, 1, 0, BARBARIAN, 2]);
    expect(sideCounts(state)).toEqual([
      { side: 1, villages: 3 },
      { side: 0, villages: 1 },
      { side: 2, villages: 1 },
    ]);
    expect(legend(state, new Set([2]), 1)).toEqual([
      { side: 1, villages: 3 },
      { side: 2, villages: 1 },
    ]);
  });

  it('shows the last frame at or before a day', () => {
    expect(frameForDay(chronicleFixture.map, 2)).toBe(2);
    expect(frameForDay(chronicleFixture.map, 9)).toBe(3);
    expect(frameForDay({ ...chronicleFixture.map, frameDays: [2, 3] }, 0)).toBe(0);
  });

  it('groups the timeline by day', () => {
    expect(entriesByDay(chronicleFixture.entries).map((day) => [day.day, day.entries.length])).toEqual([
      [1, 1],
      [2, 1],
      [3, 1],
    ]);
  });

  it('tells a conquest with its notes in both languages', () => {
    const [first, second] = chronicleFixture.entries;
    expect(entryText(en, first!)).toEqual({
      line: 'Anna took Barbarian village (8|8) from the barbarians.',
      notes: ['The first conquest of the world.', 'A banner keep changed hands.'],
    });
    expect(entryText(en, second!).line).toBe('Anna took Wulfsburg (5|5) from Boris.');
    expect(entryText(en, second!).notes).toEqual(['It was the last village of Boris.']);
    expect(entryText(de, second!).line).toBe('Anna nahm Boris Wulfsburg (5|5) ab.');
  });

  it('says who took several villages from whom', () => {
    const haul = {
      ...chronicleFixture.entries[1]!,
      kind: 'CONQUESTS' as const,
      facts: { ...chronicleFixture.entries[1]!.facts, village: null, eliminated: null, count: 3 },
    };
    expect(entryText(en, haul).line).toBe('Anna took 3 villages from Boris.');
    expect(entryText(de, haul).line).toBe('Anna nahm Boris 3 Dörfer ab.');
    const fromBarbarians = { ...haul, facts: { ...haul.facts, from: null } };
    expect(entryText(en, fromBarbarians).line).toBe('Anna took 3 villages from the barbarians.');
    expect(entryText(de, fromBarbarians).line).toBe('Anna nahm den Barbaren 3 Dörfer ab.');
  });

  it('says how long a game day lasts', () => {
    expect(gameDayText(en, 6, 'en')).toBe('A game day lasts 4 hours here.');
    expect(gameDayText(de, 48, 'de')).toBe('Ein Spieltag dauert hier 30 Minuten.');
  });

  it('names a guild founder without repeating the tag of the guild just named', () => {
    const founded = {
      ...chronicleFixture.entries[0]!,
      kind: 'GUILD_FOUNDED' as const,
      facts: {
        ...chronicleFixture.entries[0]!.facts,
        side: { kind: 'GUILD' as const, id: 4, name: 'Iron Wolves', tag: 'IW', npc: false, court: null },
        player: { id: 1, name: 'Aldric', npc: false, guildId: 4, guildTag: 'IW' },
      },
    };
    expect(entryText(en, founded).line).toBe('Aldric founded [IW] Iron Wolves.');
    expect(entryText(de, founded).line).toBe('Aldric gründete [IW] Iron Wolves.');
  });

  it('tells the end with how it was won', () => {
    const end = chronicleFixture.entries[2]!;
    expect(entryText(en, end)).toEqual({
      line: 'The world ended. Anna won.',
      notes: ['Won with the most points at the end.'],
    });
  });
});
