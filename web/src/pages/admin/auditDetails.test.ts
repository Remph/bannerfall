import { describe, expect, it } from 'vitest';
import { de } from '../../i18n/de';
import { en } from '../../i18n/en';
import { pregameWorldSettings } from '../../testing/fixtures';
import { auditDetails, settingNames } from './auditDetails';

const details = (action: string, values: Record<string, unknown>) => auditDetails(action, values, en, 'en');

describe('the details of an admin action', () => {
  it('list the values, and a change as old → new', () => {
    expect(details('CHEAT_RESOURCES', { wood: 1000, clay: 0 })).toBe('Wood 1000 · Clay 0');
    expect(details('WORLD_SETTINGS', { speed: [1, 2.5], inviteCode: ['a', 'b'] })).toBe(
      'World speed 1 → 2.5 · Invite code a → b',
    );
    expect(details('RESET_PASSWORD', { name: 'Ben', generated: true })).toBe('name Ben · password made up yes');
  });

  it('say codes in words', () => {
    expect(details('WORLD_SETTINGS', { guildBannersEnabled: [false, true] })).toBe('Guild banners no → yes');
    expect(details('GRANT_BANNER', { type: 'WAR', tier: 2, reason: '' })).toBe('banner War banner · tier 2 · reason –');
    expect(details('WORLD_SETTINGS', { mode: ['STANDARD', 'BLITZ'], turnHours: [[12], [12, 20]] })).toBe(
      'Kind of world standard → Blitz · Turns run at 12 → 12, 20',
    );
    expect(auditDetails('CHANGE_ROLE', { from: 'PLAYER', to: 'ADMIN' }, de, 'de')).toBe('von Spieler · zu Host');
  });

  it('leave alone what somebody wrote, and what has no words', () => {
    expect(details('CHANGE_ROLE', { name: 'OPEN' })).toBe('name OPEN');
    expect(details('NPC_GUILD', { from: null, to: 'WAR' })).toBe('from – · to WAR');
    expect(details('SOMETHING_NEW', { whatever: 'NEW_CODE' })).toBe('whatever NEW_CODE');
  });

  it('have a name for every world setting', () => {
    const unnamed = Object.keys(pregameWorldSettings).filter(
      (key) => !(key in settingNames(en)) && !(key in en.admin.audit.details),
    );
    expect(unnamed).toEqual([]);
  });

  it('have the same words in both languages', () => {
    for (const part of ['actions', 'details', 'targets', 'values'] as const) {
      expect(Object.keys(de.admin.audit[part])).toEqual(Object.keys(en.admin.audit[part]));
    }
  });
});
