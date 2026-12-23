import { describe, expect, it } from 'vitest';
import { de } from '../i18n/de';
import { en } from '../i18n/en';
import { kindText, kindsInWorld } from './worldKinds';

const kinds = (['ATTACK', 'MESSAGE', 'GUILD_INVITE', 'HELP_REQUEST', 'TURN'] as const).map((kind) => ({
  kind,
  enabled: true,
}));
const names = (list: { kind: string }[]) => list.map(({ kind }) => kind);

describe('kindsInWorld (UI review 2.1, finding 11)', () => {
  it('lists requests from allies only in a solo world', () => {
    expect(names(kindsInWorld(kinds, { soloMode: true, guildsEnabled: true, mode: 'STANDARD' }))).toContain(
      'HELP_REQUEST',
    );
    expect(names(kindsInWorld(kinds, { soloMode: false, guildsEnabled: true, mode: 'STANDARD' }))).not.toContain(
      'HELP_REQUEST',
    );
  });

  it('lists guild invitations only where guilds are on', () => {
    expect(names(kindsInWorld(kinds, { soloMode: false, guildsEnabled: false, mode: 'BLITZ' }))).toEqual([
      'ATTACK',
      'MESSAGE',
    ]);
  });

  it('lists in a world in turns only what is sent there, and turns nowhere else', () => {
    expect(names(kindsInWorld(kinds, { soloMode: false, guildsEnabled: true, mode: 'TURNS' }))).toEqual([
      'MESSAGE',
      'GUILD_INVITE',
      'TURN',
    ]);
  });

  it('promises no message about the victory clock in a world in turns', () => {
    for (const push of [en.push, de.push]) {
      expect(kindText(push, 'WORLD_END', { mode: 'TURNS' })).toEqual(push.worldEndInTurns);
      expect(kindText(push, 'WORLD_END', { mode: 'STANDARD' })).toEqual({
        name: push.kinds.WORLD_END,
        hint: push.kindHints.WORLD_END,
      });
      expect(kindText(push, 'TURN', { mode: 'TURNS' }).name).toBe(push.kinds.TURN);
      expect(kindText(push, 'WORLD_END', undefined).name).toBe(push.kinds.WORLD_END);
    }
  });

  it('keeps every kind while the world is unknown', () => {
    expect(kindsInWorld(kinds, undefined)).toEqual(kinds);
  });
});
