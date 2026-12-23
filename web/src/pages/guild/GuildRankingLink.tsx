import { Link } from 'react-router';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../i18n';
import { rankingPath } from '../ranking/rankingPaths';
import styles from './Guild.module.css';

/** Every guild of the world stands in the ranking: the way there from the guild page. */
export function GuildRankingLink() {
  const { t } = useI18n();
  return (
    <p className={styles.rankingLine}>
      <Link viewTransition to={rankingPath(0, 'POINTS', 'guilds')} className={styles.pageLink}>
        {t.guild.allGuilds}
        <Icon name="chevronRight" />
      </Link>
    </p>
  );
}
