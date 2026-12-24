import { MARKER_PATHS, type MarkerKind } from '../../game/mapMovements';
import { BUILDING_PARTS } from '../village/scene/buildingParts';
import styles from './MapPage.module.css';

/**
 * A movement badge as the canvas draws it, for the legend and the village panel: a round
 * badge in the kind's colour with the swords. Decoration only, the text next to it says what it is.
 */
export function MarkerIcon({ kind }: { kind: MarkerKind }) {
  return (
    <svg className={styles.marker} data-kind={kind} viewBox="-3 -3 30 30" aria-hidden="true">
      <circle cx="12" cy="12" r="14" />
      <path d={MARKER_PATHS[kind]} transform="translate(2.4 2.4) scale(0.8)" />
    </svg>
  );
}

const { banner } = BUILDING_PARTS;

/** The faded banner of a used banner chance as the canvas draws it, for the legend. */
export function UsedBannerIcon() {
  return (
    <svg
      className={styles.usedBanner}
      viewBox={`${-banner.w / 2 - 30} ${-banner.h - 30} ${banner.w + 60} ${banner.h + 60}`}
      aria-hidden="true"
    >
      <path className={styles.usedBannerEdge} d={banner.edge} />
      {banner.layers.map(([ink, , d]) => (
        <path key={ink} data-ink={ink} d={d} />
      ))}
    </svg>
  );
}

/** The sheet of paper on a village with the player's own note, for the legend. */
export function NoteIcon() {
  return (
    <svg className={styles.noteIcon} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 2 H9.5 L12 4.5 V14 H4 Z" />
      <path d="M9.5 2 V4.5 H12 M6 9 H10 M6 11.5 H10" />
    </svg>
  );
}
