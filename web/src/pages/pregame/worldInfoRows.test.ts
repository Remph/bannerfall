import { describe, expect, it } from 'vitest';
import type { World } from '../../api/queries/world';
import { en } from '../../i18n/en';
import { turnWorld, world } from '../../testing/fixtures';
import { notInWorldInfo, worldInfoRows } from './worldInfoRows';

const value = (label: string, changes: Partial<World> = {}) =>
  worldInfoRows({ ...world, ...changes }, en, 'en').find((row) => row.label === label)?.value;

describe('the world settings every player may see', () => {
  it('tell about every setting the server sends, or say why not', () => {
    const rows = [world, { ...world, mode: 'BLITZ' as const }, turnWorld].flatMap((shown) =>
      worldInfoRows(shown, en, 'en'),
    );
    const told = new Set([...rows.flatMap((row) => row.of), ...notInWorldInfo]);
    expect(Object.keys(world).filter((key) => !told.has(key as keyof World))).toEqual([]);
  });

  it('name the kind of world, the plain one too', () => {
    expect(value('Kind of world')).toBe('Standard: it runs day and night');
    expect(value('Kind of world', { soloMode: true })).toContain('Solo');
    expect(value('Kind of world', { mode: 'BLITZ' })).toContain('Blitz');
  });

  it('have the lord guilds, the guild banners and the standard theft', () => {
    expect(value('Lords form guilds', { guildsEnabled: true, npcGuildsEnabled: true })).toBe('yes, up to 3 lords each');
    expect(value('Lords form guilds')).toBe('no');
    expect(value('Guild banners', { guildsEnabled: true, guildBannersEnabled: true })).toBe('yes');
    expect(value('Standard theft')).toContain('standard');
    expect(value('Standard theft', { standardTheftEnabled: false })).toBe('no');
  });

  it('say no to a rule whose other half is off', () => {
    expect(value('Lords form guilds', { guildsEnabled: false, npcGuildsEnabled: true })).toBe('no');
    expect(value('Guild banners', { guildsEnabled: false, guildBannersEnabled: true })).toBe('no');
    expect(value('Standard theft', { bannersEnabled: false, standardTheftEnabled: true })).toBe('no');
  });
});
