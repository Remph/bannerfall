import type { PushSettings } from '../api/queries/push';
import type { World } from '../api/queries/world';
import type { Dictionary } from '../i18n/en';
import type { PushKind } from './pushMessage';

type Kinds = PushSettings['kinds'];

/** The name and the hint of a kind. In turns the victory clock is in the turn's summary, never a push. */
export function kindText(
  push: Dictionary['push'],
  kind: PushKind,
  world: Pick<World, 'mode'> | undefined,
): { name: string; hint: string } {
  return kind === 'WORLD_END' && world?.mode === 'TURNS'
    ? push.worldEndInTurns
    : { name: push.kinds[kind], hint: push.kindHints[kind] };
}

/** All a world in turns sends: what happens in a turn is in its summary. */
const inTurns: ReadonlySet<PushKind> = new Set<PushKind>(['TURN', 'MESSAGE', 'GUILD_INVITE', 'WORLD_END']);

/**
 * The push kinds this world can send: help requests come only from the
 * lords of a solo world (the server's `NpcHelp`), guild invitations only where guilds are on. Unknown
 * world (still loading): all of them.
 */
export function kindsInWorld(
  kinds: Kinds,
  world: Pick<World, 'soloMode' | 'guildsEnabled' | 'mode'> | undefined,
): Kinds {
  if (world === undefined) {
    return kinds;
  }
  return kinds.filter(
    ({ kind }) =>
      (world.mode === 'TURNS' ? inTurns.has(kind) : kind !== 'TURN') &&
      (kind !== 'HELP_REQUEST' || world.soloMode) &&
      (kind !== 'GUILD_INVITE' || world.guildsEnabled),
  );
}
