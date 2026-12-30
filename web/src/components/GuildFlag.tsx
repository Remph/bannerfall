import type { ReactNode } from 'react';
import { useMyGuild } from '../api/queries/guilds';
import { guildColor } from '../game/politicalMap';
import { useEffectiveTheme } from '../theme/useEffectiveTheme';
import { SWALLOWTAIL } from './bannerParts';
import styles from './GuildFlag.module.css';

/**
 * A small flag in front of a guild's [TAG]: the colour the guild has on the overview map's Guilds
 * layer, the player's own guild always in the green of friends. Decoration only: the tag says the same.
 * `children`: the tag, which stays on the flag's line when a long name after it goes to the next one.
 */
export function GuildFlag({ guildId, children }: { guildId: number; children?: ReactNode }) {
  const theme = useEffectiveTheme();
  const own = useMyGuild().data?.guild?.id === guildId;
  return (
    <span className={styles.together}>
      <svg className={styles.flag} viewBox="4 10 40 50" aria-hidden="true">
        <path d={SWALLOWTAIL.cloth} fill={own ? 'var(--map-mate)' : guildColor(guildId, theme)} />
      </svg>
      {children}
    </span>
  );
}
