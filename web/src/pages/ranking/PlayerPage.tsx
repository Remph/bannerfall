import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError, errorMessage } from '../../api/errors';
import { useDeletePlayer } from '../../api/queries/admin';
import { useCurrentAccount } from '../../api/queries/auth';
import { useEnemies, useInvitePlayer, useMyGuild } from '../../api/queries/guilds';
import { usePlayerProfile, type PlayerProfile } from '../../api/queries/ranking';
import { useWorld } from '../../api/queries/world';
import { useDiplomacy, useInviteLord } from '../../api/queries/diplomacy';
import { NameNote } from '../../components/NameNote';
import { AchievementBadge } from '../../components/AchievementBadge';
import { BackLink } from '../../components/BackLink';
import { Icon } from '../../components/Icon';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { GuildFlag } from '../../components/GuildFlag';
import { ErrorMessage } from '../../components/ErrorMessage';
import { Sheet } from '../../components/Sheet';
import { sortEarned } from '../../game/achievements';
import { enemySets, isEnemyPlayer } from '../../game/enemies';
import { inviteBlock, lordState, signedTrust } from '../../game/diplomacy';
import { formatCoords, formatDateTime, formatNumber, formatWhen } from '../../game/format';
import { useGameNow } from '../../game/useServerTime';
import { bracketTag, profileInvite } from '../../game/guilds';
import { isFemaleLordName, lordVariantKey } from '../../game/lordVariants';
import { byName } from '../../game/villageOrder';
import { useI18n } from '../../i18n';
import { useWorldStill } from '../../layout/worldEnd';
import { ActionsStayOn } from '../../layout/ActionsStayOn';
import { useCurrentVillageId } from '../../layout/useCurrentVillageId';
import { achievementName, levelName } from '../achievements/achievementText';
import { conversationPath } from '../messages/messagePaths';
import { mapPath } from '../rally/rallyPaths';
import { EnemyMenu } from '../guild/EnemyMenu';
import { EnemyPill } from '../guild/EnemyPill';
import { guildPath } from '../guild/guildPaths';
import { HistoryCard, StatisticsCard } from './PlayerStatistics';
import { parsePlayerId, rankingPath } from './rankingPaths';
import { BreakableName } from '../../components/BreakableName';
import { LoadError } from '../../components/LoadError';
import { WindowButtons } from '../../components/WindowButtons';
import { PageHead } from '../../components/PageHead';
import styles from './PlayerPage.module.css';

/**
 * /players/:id – a player's profile: rank, points, villages, statistics and their history,
 * achievements (04-api *World & player*).
 */
export function PlayerPage() {
  const playerId = parsePlayerId(useParams().playerId);
  if (playerId === undefined) {
    return <ProfileError error={new ApiError(404, 'PLAYER_NOT_FOUND', 'Not found')} />;
  }
  return <Profile playerId={playerId} />;
}

function Profile({ playerId }: { playerId: number }) {
  const { t } = useI18n();
  const profile = usePlayerProfile(playerId);
  if (profile.isError) {
    return <ProfileError error={profile.error} onRetry={() => void profile.refetch()} />;
  }
  if (profile.isPending) {
    return <p>{t.common.loading}</p>;
  }
  return <ProfileView profile={profile.data} />;
}

function ProfileError({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const { t } = useI18n();
  // asking again finds no player who isn't there
  const gone = error instanceof ApiError && error.code === 'PLAYER_NOT_FOUND';
  return (
    <div className={styles.page}>
      <ToRanking />
      <LoadError title={t.map.actions.profile} error={error} onRetry={gone ? undefined : onRetry} />
    </div>
  );
}

/**
 * A lord's variant (09-npc-lords §16.7): its title and line once the player has met it, a
 * muted "not met yet" before. A met lord without a variant (spawned before 2.1) shows nothing extra.
 */
function LordVariantLine({ profile }: { profile: PlayerProfile }) {
  const { t } = useI18n();
  if (profile.lordVariant == null) {
    return <p className={styles.hint}>{t.profile.lordNotMet}</p>;
  }
  const key = profile.lordVariant.key == null ? null : lordVariantKey(profile.lordVariant.key);
  if (key == null) {
    return null;
  }
  const variant = t.profile.lordVariants[key];
  return (
    <div className={styles.lordVariant}>
      <p className={styles.lordTitle}>
        {t.profile.lordTitle(profile.name, isFemaleLordName(profile.name) ? variant.titleFemale : variant.title)}
      </p>
      <p className={styles.facts}>{variant.line}</p>
    </div>
  );
}

function ToRanking() {
  const { t } = useI18n();
  return <BackLink to={rankingPath(0)}>{t.profile.back}</BackLink>;
}

function ProfileView({ profile }: { profile: PlayerProfile }) {
  const { t, language } = useI18n();
  const me = useCurrentAccount();
  const currentVillageId = useCurrentVillageId();
  const isMe = profile.id === me.playerId;
  const navigate = useNavigate();
  const isEnemy = isEnemyPlayer(enemySets(useEnemies().data), { id: profile.id, guildId: profile.guild?.id });

  return (
    <div className={styles.page}>
      <PageHead
        back={<ToRanking />}
        title={
          <>
            <BreakableName>{profile.name}</BreakableName>
            {isMe && <NameNote className={styles.tag}>{t.map.youTag}</NameNote>}
            {profile.npc && <NameNote className={styles.tag}>{t.map.npcTag}</NameNote>}
            {isEnemy && <EnemyPill inText />}
          </>
        }
      >
        <p className={styles.facts}>
          {t.profile.rank(profile.rank)} · {t.profile.points(formatNumber(profile.points, language))}
        </p>
        {profile.guild != null && (
          <p className={styles.facts}>
            {t.profile.guild}:{' '}
            <Link viewTransition to={guildPath(profile.guild.id)} className={styles.guildLink}>
              <GuildFlag guildId={profile.guild.id}>{bracketTag(profile.guild.tag)}</GuildFlag> {profile.guild.name}
            </Link>
          </p>
        )}
        {profile.npc && <LordVariantLine profile={profile} />}
        {profile.npc && <p className={styles.hint}>{t.profile.npcHint}</p>}
        {/* on the account server, which asks for its own login */}
        {profile.careerUrl != null && (
          <p className={styles.facts}>
            <a href={profile.careerUrl} target="_blank" rel="noopener noreferrer" className={styles.careerLink}>
              {t.profile.career}
            </a>
          </p>
        )}
        {!isMe && (
          <div className={styles.actions}>
            {/* NPC lords don't read mail */}
            {!profile.npc && (
              <>
                {/* messages stay open in an ended world */}
                <ActionsStayOn>
                  <Button
                    type="button"
                    onClick={() => void navigate(conversationPath(profile.id), { viewTransition: true })}
                  >
                    {t.messages.write}
                  </Button>
                </ActionsStayOn>
                {/* keyed: an error or a pending request belongs to this player, not to the next profile */}
                <InviteToGuild key={profile.id} profile={profile} />
              </>
            )}
            {/* a lord: its trust, and the invite of a solo world */}
            {profile.npc && <InviteLord key={profile.id} lordId={profile.id} name={profile.name} />}
            {/* the guild leader's "…"; also for NPC lords */}
            <span key={`enemy${profile.id}`} className={styles.enemyMenu}>
              <EnemyMenu
                targets={[{ kind: 'PLAYER', targetId: profile.id, name: profile.name }]}
                label={t.guild.enemies.more(profile.name)}
              />
            </span>
          </div>
        )}
      </PageHead>
      <Card title={t.profile.villages}>
        {profile.villages.length === 0 ? (
          <p className={styles.empty}>{t.profile.noVillages}</p>
        ) : (
          <ul className={styles.villages}>
            {byName(profile.villages).map((village) => (
              <li key={village.id} className={styles.village}>
                <span className={styles.villageName}>{village.name}</span>
                <span className={styles.villageMeta}>
                  {currentVillageId === undefined ? (
                    formatCoords(village.x, village.y)
                  ) : (
                    <Link
                      viewTransition
                      to={mapPath(currentVillageId, village)}
                      aria-label={`${t.profile.onMap}: ${formatCoords(village.x, village.y)}`}
                    >
                      {formatCoords(village.x, village.y)}
                    </Link>
                  )}{' '}
                  · {formatNumber(village.points, language)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <StatisticsCard stats={profile.stats} />
      <HistoryCard key={profile.id} playerId={profile.id} name={profile.name} />
      {!profile.npc && <EarnedAchievements profile={profile} isMe={isMe} />}
      {me.role === 'ADMIN' && !isMe && <DeletePlayer profile={profile} />}
    </div>
  );
}

/**
 * Guild leaders can invite the player straight from the profile, through the same request as the
 * name field on the guild page (and so the same checks on the server).
 */
function InviteToGuild({ profile }: { profile: PlayerProfile }) {
  const { t } = useI18n();
  const me = useCurrentAccount();
  const world = useWorld();
  const mine = useMyGuild();
  const invite = useInvitePlayer();
  const state = profileInvite({
    guildsEnabled: world.data?.guildsEnabled === true,
    mine: mine.data,
    maxMembers: world.data?.guildMaxMembers ?? 0,
    viewerPlayerId: me.playerId,
    profile,
  });

  // An error (say, the player joined another guild meanwhile) stays visible after the refresh hides
  // the button, so it doesn't vanish without a word.
  return (
    <>
      {state === 'invite' && (
        <Button
          type="button"
          variant="secondary"
          disabled={invite.isPending}
          onClick={() => invite.mutate(profile.name)}
        >
          {t.profile.invite}
        </Button>
      )}
      {state === 'invited' && <p className={styles.hint}>{t.profile.invited}</p>}
      {state === 'full' && <p className={styles.hint}>{t.profile.inviteFull}</p>}
      {invite.isError && <ErrorMessage>{errorMessage(t, invite.error)}</ErrorMessage>}
    </>
  );
}

/**
 * A lord's trust in the player and, in a solo world, the same invite as on the Diplomacy page;
 * a lord already allied or out of reach links to that page instead.
 */
function InviteLord({ lordId, name }: { lordId: number; name: string }) {
  const { t, language } = useI18n();
  const labels = t.diplomacy;
  const world = useWorld().data;
  const page = useDiplomacy(world?.guildsEnabled === true && world.npcGuildsEnabled);
  const inGuild = useMyGuild().data?.guild != null;
  const invite = useInviteLord();
  const now = useGameNow();
  // a paused or ended world takes no invite: the link instead
  const still = useWorldStill();
  const lord = [...(page.data?.allies ?? []), ...(page.data?.lords ?? [])].find((one) => one.playerId === lordId);
  // outside a solo world no lord can join a player: no trust to show
  if (page.data === undefined || lord === undefined || lord.trust === null) {
    return null;
  }
  const state = lordState(lord, now);
  const open = !still && state.kind === 'open' && inviteBlock(page.data, inGuild) === null;
  return (
    <>
      <p className={styles.hint}>
        {labels.trust} {signedTrust(lord.trust)}
        {lord.bar !== null && !lord.ally && ` · ${labels.joinsAt(lord.bar)}`}
        {state.kind === 'invited' && ` · ${labels.invited}`}
        {state.kind === 'waiting' && ` · ${labels.askAgain(formatWhen(state.until, now, language))}`}
      </p>
      {open ? (
        <Button
          type="button"
          variant="secondary"
          aria-label={labels.inviteFor(name)}
          disabled={invite.isPending}
          onClick={() => invite.mutate(lordId)}
        >
          {labels.invite}
        </Button>
      ) : (
        <Link viewTransition to="/diplomacy" className={styles.pageLink}>
          {labels.title}
          <Icon name="chevronRight" />
        </Link>
      )}
      {invite.isError && <ErrorMessage>{errorMessage(t, invite.error)}</ErrorMessage>}
    </>
  );
}

/** The achievements the player has earned: public (02-game-rules §19). Only his own page links to the progress. */
function EarnedAchievements({ profile, isMe }: { profile: PlayerProfile; isMe: boolean }) {
  const { t, language } = useI18n();
  const earned = sortEarned(profile.achievements);
  return (
    <Card title={t.achievements.profileTitle}>
      {earned.length === 0 ? (
        <p className={styles.empty}>{t.achievements.profileEmpty}</p>
      ) : (
        <ul className={styles.badges}>
          {earned.map((achievement) => {
            const name = achievementName(t, achievement.key);
            // a one-time achievement is level 1 too, but has no level to name
            const levelText = achievement.leveled ? levelName(t, achievement.level) : null;
            const label = t.achievements.badgeLabel(name, levelText);
            return (
              <li
                key={achievement.key}
                className={styles.badgeItem}
                title={`${label} · ${t.achievements.earnedOn(formatDateTime(Date.parse(achievement.earnedAt), language))}`}
              >
                <AchievementBadge badge={achievement} size={48} />
                <span className={styles.badgeName}>
                  {name}
                  {levelText !== null && <span className={styles.badgeLevel}> {levelText}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {isMe && (
        <p className={styles.more}>
          <Link viewTransition to="/achievements">
            {t.achievements.viewAll}
          </Link>
        </p>
      )}
    </Card>
  );
}

/** Admin only: deleting asks first in a sheet; afterwards the profile no longer exists, so back to the ranking. */
function DeletePlayer({ profile }: { profile: PlayerProfile }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const remove = useDeletePlayer();
  const [open, setOpen] = useState(false);

  // Admin endpoints stay open in an ended world.
  return (
    <ActionsStayOn>
      <div>
        <Button type="button" variant="danger" onClick={() => setOpen(true)}>
          {t.profile.admin.delete}
        </Button>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title={t.profile.admin.title}>
        <div className={styles.confirm}>
          <p>{t.profile.admin.text(profile.name)}</p>
          {remove.isError && <ErrorMessage>{errorMessage(t, remove.error)}</ErrorMessage>}
          <WindowButtons onBack={() => setOpen(false)}>
            <Button
              type="button"
              variant="danger"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate(profile.id, {
                  onSuccess: () => {
                    setOpen(false);
                    void navigate(rankingPath(0), { replace: true });
                  },
                })
              }
            >
              {t.profile.admin.confirm}
            </Button>
          </WindowButtons>
        </div>
      </Sheet>
    </ActionsStayOn>
  );
}
