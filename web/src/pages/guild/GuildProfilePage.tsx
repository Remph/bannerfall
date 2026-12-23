import { Navigate, useParams } from 'react-router';
import { ApiError } from '../../api/errors';
import { useCurrentAccount } from '../../api/queries/auth';
import { useGuild } from '../../api/queries/guilds';
import { useWorld } from '../../api/queries/world';
import { BackLink } from '../../components/BackLink';
import { useI18n } from '../../i18n';
import { LoadError } from '../../components/LoadError';
import styles from './Guild.module.css';
import { GuildView } from './GuildView';
import { OWN_GUILD_PATH, parseGuildId } from './guildPaths';
import { memberLimit } from './memberLimit';

/** /guilds/:id – any guild, read-only; the viewer's own guild is the /guild page. */
export function GuildProfilePage() {
  const guildId = parseGuildId(useParams().guildId);
  if (guildId === undefined) {
    return <GuildError error={new ApiError(404, 'GUILD_NOT_FOUND', 'Not found')} />;
  }
  return <Profile guildId={guildId} />;
}

function Profile({ guildId }: { guildId: number }) {
  const { t } = useI18n();
  const me = useCurrentAccount();
  const world = useWorld();
  const guild = useGuild(guildId);
  if (guild.isError) {
    return <GuildError error={guild.error} onRetry={() => void guild.refetch()} />;
  }
  if (guild.data === undefined || world.data === undefined) {
    return <p>{t.common.loading}</p>;
  }
  // The viewer's own guild has its tools on /guild.
  if (guild.data.members.some((member) => member.playerId === me.playerId)) {
    return <Navigate to={OWN_GUILD_PATH} replace />;
  }
  return <GuildView guild={guild.data} ownPlayerId={null} maxMembers={memberLimit(guild.data, world.data)} back />;
}

function GuildError({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const { t } = useI18n();
  const gone = error instanceof ApiError && error.code === 'GUILD_NOT_FOUND';
  return (
    <div className={styles.page}>
      <BackLink to={OWN_GUILD_PATH}>{t.guild.back}</BackLink>
      <LoadError title={t.guild.title} error={error} onRetry={gone ? undefined : onRetry} />
    </div>
  );
}
