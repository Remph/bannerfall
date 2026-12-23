import { useCurrentAccount } from '../../api/queries/auth';
import { useMyGuild } from '../../api/queries/guilds';
import { useWorld } from '../../api/queries/world';
import { TutorialHint } from '../../components/TutorialHint';
import { useI18n } from '../../i18n';
import { CreateGuildCard } from './CreateGuildCard';
import { InvitationsCard } from './InvitationsCard';
import { LoadError } from '../../components/LoadError';
import styles from './Guild.module.css';
import { GuildRankingLink } from './GuildRankingLink';
import { GuildView } from './GuildView';

/**
 * /guild – the player's own guild, or the way into one: found it, accept an invitation, look at the
 * others (02-game-rules §16). Also works in the pre-game.
 */
export function GuildPage() {
  const { t } = useI18n();
  const me = useCurrentAccount();
  const world = useWorld();
  const mine = useMyGuild();

  if (mine.isError || world.isError) {
    return (
      <div className={styles.page}>
        <LoadError
          title={t.guild.title}
          error={mine.error ?? world.error}
          onRetry={() => {
            void mine.refetch();
            void world.refetch();
          }}
        />
      </div>
    );
  }
  if (mine.data === undefined || world.data === undefined) {
    return <p>{t.common.loading}</p>;
  }

  const { guild, invitations } = mine.data;
  if (guild !== null && guild !== undefined) {
    return (
      <GuildView guild={guild} ownPlayerId={me.playerId} maxMembers={world.data.guildMaxMembers}>
        <GuildRankingLink />
      </GuildView>
    );
  }
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{t.guild.title}</h1>
        <p className={styles.hint}>
          {!world.data.guildsEnabled
            ? t.guild.disabled
            : world.data.soloMode
              ? t.guild.explainerSolo
              : t.guild.explainer}
        </p>
        <TutorialHint steps={['GUILD']} />
        {/* where guilds are founded and joined, say what joining before the opening does */}
        {world.data.phase === 'PREGAME' && world.data.guildsEnabled && world.data.guildStartTogether && (
          <p className={styles.startTogether}>{t.guild.startTogether}</p>
        )}
      </header>
      {world.data.guildsEnabled && <InvitationsCard invitations={invitations} />}
      {world.data.guildsEnabled && <CreateGuildCard />}
      <GuildRankingLink />
    </div>
  );
}
