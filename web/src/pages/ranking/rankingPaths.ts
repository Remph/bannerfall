import type { RankingKind } from '../../api/queries/ranking';

/** The ranking tabs in their order, and their name in the URL. */
export const RANKING_KINDS: readonly RankingKind[] = ['POINTS', 'ATTACKER', 'DEFENDER', 'PLUNDERER'];

/** Whose ranking: every player, or the guilds with the sums of their members. */
export const RANKING_VIEWS = ['players', 'guilds'] as const;
export type RankingView = (typeof RANKING_VIEWS)[number];

/**
 * `/ranking`, `/ranking?page=2`, `/ranking?by=attacker&page=2`: pages are 1-based in the URL,
 * 0-based for the server; the points tab has no `by`, the guilds have `?view=guilds`.
 */
export function rankingPath(page: number, by: RankingKind = 'POINTS', view: RankingView = 'players'): string {
  const params = new URLSearchParams();
  if (view !== 'players') {
    params.set('view', view);
  }
  if (by !== 'POINTS') {
    params.set('by', by.toLowerCase());
  }
  if (page > 0) {
    params.set('page', String(page + 1));
  }
  const query = params.toString();
  return query === '' ? '/ranking' : `/ranking?${query}`;
}

/** The tab of `?by=` (the points for anything unknown). */
export function rankingKindFromSearch(params: URLSearchParams): RankingKind {
  const by = params.get('by')?.toUpperCase();
  return RANKING_KINDS.find((kind) => kind === by) ?? 'POINTS';
}

/** Whose ranking `?view=` asks for (the players' for anything unknown). */
export function rankingViewFromSearch(params: URLSearchParams): RankingView {
  return params.get('view') === 'guilds' ? 'guilds' : 'players';
}

/** `/players/12`: a player's profile. */
export function playerPath(playerId: number): string {
  return `/players/${playerId}`;
}

/** `/statistics`: the world statistics. */
export const STATISTICS_PATH = '/statistics';

/** `/players/12` → 12; anything else → undefined. */
export function parsePlayerId(param: string | undefined): number | undefined {
  return param !== undefined && /^\d{1,15}$/.test(param) && Number(param) > 0 ? Number(param) : undefined;
}
