import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useCurrentAccount } from '../../api/queries/auth';
import { useEnemies, useMyGuild } from '../../api/queries/guilds';
import {
  RANKING_PAGE_SIZE,
  useGuildRanking,
  useRanking,
  type GuildRankingEntry,
  type RankingEntry,
  type RankingKind,
} from '../../api/queries/ranking';
import { useWorld } from '../../api/queries/world';
import { GuildFlag } from '../../components/GuildFlag';
import { NameNote } from '../../components/NameNote';
import { Pagination } from '../../components/Pagination';
import { SegmentedControl } from '../../components/SegmentedControl';
import { enemySets, isEnemyPlayer, type EnemySets } from '../../game/enemies';
import { formatNumber } from '../../game/format';
import { bracketTag } from '../../game/guilds';
import { pageCount } from '../../game/reports';
import { useI18n } from '../../i18n';
import { EnemyPill } from '../guild/EnemyPill';
import { guildPath } from '../guild/guildPaths';
import { pageFromSearch } from '../reports/reportPaths';
import {
  RANKING_KINDS,
  RANKING_VIEWS,
  STATISTICS_PATH,
  playerPath,
  rankingKindFromSearch,
  rankingPath,
  rankingViewFromSearch,
} from './rankingPaths';
import { BreakableName } from '../../components/BreakableName';
import { LoadError } from '../../components/LoadError';
import styles from './RankingPage.module.css';
import { VictoryCard } from './VictoryCard';

/**
 * /ranking?view=&by=&page= – how the world is won, then all players (NPC lords marked) or all guilds, by
 * points or, in the other tabs, by a statistics total (05-frontend §3). A guild counts the sums of its
 * present members. A line opens the profile or the guild's page.
 */
export function RankingPage() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const page = pageFromSearch(params);
  const by = rankingKindFromSearch(params);
  const view = rankingViewFromSearch(params);
  const players = useRanking(page, by, view === 'players');
  const guilds = useGuildRanking(page, by, view === 'guilds');
  const ranking = view === 'guilds' ? guilds : players;
  const world = useWorld().data;
  const showViews = view === 'guilds' || world?.guildsEnabled === true || world?.npcGuildsEnabled === true;
  const navigate = useNavigate();

  const total = ranking.data?.total ?? 0;
  const pages = pageCount(total, RANKING_PAGE_SIZE);
  // a page beyond the last one (players were deleted meanwhile, or a typed URL): the last page
  if (ranking.data?.entries.length === 0 && page > 0 && total > 0 && !ranking.isFetching) {
    return <Navigate to={rankingPath(pages - 1, by, view)} replace />;
  }

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{t.ranking.title}</h1>
        <p className={styles.meta}>
          {ranking.data !== undefined && <>{(view === 'guilds' ? t.ranking.guildCount : t.ranking.count)(total)} · </>}
          <Link viewTransition to={STATISTICS_PATH} className={styles.statisticsLink}>
            {t.ranking.worldStatistics}
          </Link>
        </p>
      </header>
      {/* desktop: the list left, the victory card at the right; phones: the card first */}
      <div className={styles.columns}>
        <div className={styles.victoryColumn}>
          <VictoryCard />
        </div>
        <div className={styles.listColumn}>
          <div className={styles.tabs}>
            {showViews && (
              <SegmentedControl
                label={t.ranking.viewLabel}
                options={RANKING_VIEWS.map((option) => ({ value: option, label: t.ranking.views[option] }))}
                value={view}
                onChange={(option) => void navigate(rankingPath(0, by, option))}
                track
              />
            )}
            <SegmentedControl
              label={t.ranking.tabsLabel}
              options={RANKING_KINDS.map((kind) => ({ value: kind, label: t.ranking.tabs[kind] }))}
              value={by}
              onChange={(kind) => void navigate(rankingPath(0, kind, view))}
              scroll
            />
            <p className={styles.meta}>{(view === 'guilds' ? t.ranking.guildTabHint : t.ranking.tabHint)[by]}</p>
          </div>
          {ranking.isError ? (
            <LoadError error={ranking.error} onRetry={() => void ranking.refetch()} />
          ) : ranking.isPending ? (
            <p className={styles.meta}>{t.common.loading}</p>
          ) : total === 0 ? (
            <p className={styles.meta}>{view === 'guilds' ? t.ranking.noGuilds : t.ranking.empty}</p>
          ) : view === 'guilds' ? (
            <GuildLines entries={guilds.data?.entries ?? []} />
          ) : (
            <PlayerLines entries={players.data?.entries ?? []} by={by} />
          )}
          {pages > 1 && (
            <Pagination
              page={page}
              pages={pages}
              pathFor={(target) => rankingPath(target, by, view)}
              label={t.ranking.pagesLabel}
              previous={t.ranking.previous}
              next={t.ranking.next}
              info={t.ranking.page(page + 1, pages)}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function PlayerLines({ entries, by }: { entries: readonly RankingEntry[]; by: RankingKind }) {
  const enemies = enemySets(useEnemies().data);
  return (
    <ol className={styles.list} start={entries[0]?.rank}>
      {entries.map((entry, index) => (
        <Line
          key={entry.playerId}
          entry={entry}
          by={by}
          showRank={entries[index - 1]?.rank !== entry.rank}
          enemies={enemies}
        />
      ))}
    </ol>
  );
}

/** The guilds: flag, tag and name, how many members and villages, and what the tab sorts by. */
function GuildLines({ entries }: { entries: readonly GuildRankingEntry[] }) {
  const { t, language } = useI18n();
  const enemies = enemySets(useEnemies().data);
  const ownGuildId = useMyGuild().data?.guild?.id;
  return (
    <ol className={styles.list} start={entries[0]?.rank}>
      {entries.map((entry, index) => {
        const mine = entry.guildId === ownGuildId;
        const showRank = entries[index - 1]?.rank !== entry.rank;
        return (
          <li key={entry.guildId} className={mine ? `${styles.line} ${styles.mine}` : styles.line}>
            <Link viewTransition to={guildPath(entry.guildId)} className={styles.lineLink}>
              <span className={styles.rank}>
                {showRank ? entry.rank : <span className="sr-only">{entry.rank}</span>}
              </span>
              <span className={styles.who}>
                <span className={styles.name}>
                  <GuildFlag guildId={entry.guildId}>
                    <span className={styles.guildTag}>{bracketTag(entry.tag)}</span>
                  </GuildFlag>{' '}
                  <BreakableName>{entry.name}</BreakableName>
                  {mine && <NameNote className={styles.tag}>{t.victory.guildTag}</NameNote>}
                  {enemies.guilds.has(entry.guildId) && <EnemyPill inText />}
                </span>
                <span className={styles.sub}>{t.ranking.guildSub(entry.memberCount, entry.villageCount)}</span>
              </span>
              <span className={styles.points}>{formatNumber(entry.value, language)}</span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * One player: the rank (not repeated for equal values), name with tags, villages, and what the tab
 * sorts by (the points, or the statistics total).
 */
function Line({
  entry,
  by,
  showRank,
  enemies,
}: {
  entry: RankingEntry;
  by: RankingKind;
  showRank: boolean;
  /** The marks of the viewer's guild: a marked player, or one of a marked guild, gets the pill. */
  enemies: EnemySets;
}) {
  const { t, language } = useI18n();
  const me = useCurrentAccount();
  const mine = entry.playerId === me.playerId;
  return (
    <li className={mine ? `${styles.line} ${styles.mine}` : styles.line}>
      <Link viewTransition to={playerPath(entry.playerId)} className={styles.lineLink}>
        <span className={styles.rank}>{showRank ? entry.rank : <span className="sr-only">{entry.rank}</span>}</span>
        <span className={styles.who}>
          <span className={styles.name}>
            {entry.guildId != null && entry.guildTag != null && (
              <>
                <GuildFlag guildId={entry.guildId}>
                  <span className={styles.guildTag}>{bracketTag(entry.guildTag)}</span>
                </GuildFlag>{' '}
              </>
            )}
            <BreakableName>{entry.name}</BreakableName>
            {mine && <NameNote className={styles.tag}>{t.map.youTag}</NameNote>}
            {entry.npc && <NameNote className={styles.tag}>{t.map.npcTag}</NameNote>}
            {isEnemyPlayer(enemies, { id: entry.playerId, guildId: entry.guildId }) && <EnemyPill inText />}
          </span>
          <span className={styles.sub}>{t.ranking.villageCount(entry.villageCount)}</span>
        </span>
        <span className={styles.points}>{formatNumber(by === 'POINTS' ? entry.points : entry.value, language)}</span>
      </Link>
    </li>
  );
}
