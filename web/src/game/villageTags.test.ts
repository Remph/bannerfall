// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { VillageSummary } from '../api/queries/villages';
import {
  cleanVillageTag,
  loadVillageTagFilter,
  saveVillageTagFilter,
  suggestedTagColor,
  tagLook,
  tagOfVillage,
  usedVillageTags,
  villagesWithTag,
  villageTagColors,
  type VillageTagColor,
} from './villageTags';

function summary(id: number, tag: string | null, color: VillageTagColor = 'ORANGE'): VillageSummary {
  return {
    id,
    name: `Dorf ${id}`,
    x: id,
    y: id,
    points: 100,
    incomingAttacks: 0,
    tag,
    tagColor: tag === null ? null : color,
  };
}

const villages = [summary(1, 'OFF'), summary(2, null), summary(3, 'DEF'), summary(4, 'OFF')];

describe('cleanVillageTag', () => {
  it('writes capitals, keeps letters and digits only and stops at five characters', () => {
    expect(cleanVillageTag('off')).toBe('OFF');
    expect(cleanVillageTag(' d-e f2 ')).toBe('DEF2');
    expect(cleanVillageTag('äö!')).toBe('');
    expect(cleanVillageTag('abcdefgh')).toBe('ABCDE');
  });
});

describe('the tags of the villages', () => {
  it('lists each tag in use once, alphabetically', () => {
    expect(usedVillageTags(villages)).toEqual(['DEF', 'OFF']);
    expect(usedVillageTags([summary(1, null)])).toEqual([]);
  });

  it('filters by a tag, and keeps all villages without one', () => {
    expect(villagesWithTag(villages, 'OFF').map((village) => village.id)).toEqual([1, 4]);
    expect(villagesWithTag(villages, null)).toHaveLength(4);
    expect(villagesWithTag(villages, 'XYZ')).toEqual([]);
  });

  it('finds the tag of one village', () => {
    expect(tagOfVillage(villages, 3)).toEqual({ tag: 'DEF', color: 'ORANGE' });
    expect(tagOfVillage(villages, 2)).toBeNull();
    expect(tagOfVillage(villages, 99)).toBeNull();
  });
});

describe('the colour of a tag', () => {
  it('comes with the tag, and is grey while a village has none stored', () => {
    expect(tagLook(summary(1, 'OFF', 'BLUE'))).toEqual({ tag: 'OFF', color: 'BLUE' });
    expect(tagLook({ tag: 'OFF', tagColor: null })).toEqual({ tag: 'OFF', color: 'GREY' });
    expect(tagLook(summary(1, null))).toBeNull();
  });

  it('is the one the word has on another village', () => {
    expect(suggestedTagColor([summary(1, 'OFF', 'PINK'), summary(2, null)], 2, 'OFF')).toBe('PINK');
  });

  it('is the first free one for a new word, and the least used once all are taken', () => {
    expect(suggestedTagColor([summary(1, null)], 1, 'OFF')).toBe('ORANGE');
    expect(suggestedTagColor([summary(1, 'OFF', 'ORANGE'), summary(2, 'DEF', 'BLUE')], 3, 'SPY')).toBe('PURPLE');
    // the village's own old word gives its colour back
    expect(suggestedTagColor([summary(1, 'OFF', 'ORANGE')], 1, 'NEW')).toBe('ORANGE');
    const all = villageTagColors.map((color, index) => summary(index + 1, `T${index}`, color));
    expect(suggestedTagColor([...all, summary(8, 'T8', 'ORANGE')], 9, 'NEW')).toBe('PURPLE');
  });

  it('counts a word once, however many villages carry it', () => {
    const list = [summary(1, 'OFF'), summary(2, 'OFF'), summary(3, 'OFF')];
    expect(suggestedTagColor(list, 4, 'NEW')).toBe('PURPLE');
  });
});

describe('the remembered chip', () => {
  afterEach(() => sessionStorage.clear());

  it('is kept for the browser session and cleared by "All"', () => {
    expect(loadVillageTagFilter()).toBeNull();
    saveVillageTagFilter('OFF');
    expect(loadVillageTagFilter()).toBe('OFF');
    saveVillageTagFilter(null);
    expect(loadVillageTagFilter()).toBeNull();
  });
});
