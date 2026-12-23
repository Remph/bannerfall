import type { VillageTagLook } from '../game/villageTags';
import styles from './VillageTag.module.css';

/**
 * The player's own tag on a village (02-game-rules §26) as a small filled pill in the colour the
 * player gave it, next to the village's name.
 */
export function VillageTag({ tag, color }: VillageTagLook) {
  return (
    <span className={styles.tag} data-color={color}>
      {tag}
    </span>
  );
}
