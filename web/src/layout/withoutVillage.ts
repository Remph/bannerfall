import { matchPath } from 'react-router';

/**
 * The pages a player without any village (all conquered, `needsRespawn`) can still open: "/"
 * (the respawn screen) and everything about the whole world or the account rather than one
 * village. The game pages under /v/:villageId stay closed; every other address bounces to "/".
 * The patterns are the router's (router.tsx); a test compares the two.
 */
export const openWithoutVillage: readonly string[] = [
  '/',
  '/reports',
  '/reports/:reportId',
  '/messages',
  '/messages/:playerId',
  '/ranking',
  '/players/:playerId',
  '/statistics',
  '/chronicle',
  '/achievements',
  '/guild',
  '/guilds/:guildId',
  '/diplomacy',
  '/about',
  '/privacy',
  '/password',
  '/notifications',
  // both still turn everybody but the host away themselves
  '/admin',
  '/setup',
];

/** Whether `pathname` is one of the pages open without a village. */
export function isOpenWithoutVillage(pathname: string): boolean {
  return openWithoutVillage.some((pattern) => matchPath(pattern, pathname) !== null);
}
