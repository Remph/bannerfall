import type { MarkerKind } from '../../game/mapMovements';
import { BUILDING_PARTS } from '../village/scene/buildingParts';
import styles from './MapPage.module.css';
import { MARKER_DRAWINGS, MARKER_SIZE, NOTE_SHEET } from './markerDrawings';

/** The badge's radius in its own drawing. */
const RADIUS = 14;

/**
 * A movement badge as the canvas draws it, for the legend and the village panel: a round
 * badge in the kind's colour with its swords, sword or arrow. Decoration only, the text next to it says what it is.
 */
export function MarkerIcon({ kind }: { kind: MarkerKind }) {
  const { canvas, d, line } = MARKER_DRAWINGS[kind];
  const scale = (RADIUS * MARKER_SIZE) / canvas;
  return (
    <svg className={styles.marker} data-kind={kind} viewBox="-15 -15 30 30" aria-hidden="true">
      <circle r={RADIUS} />
      <path
        data-line={line !== undefined || undefined}
        style={{ strokeWidth: line }}
        d={d}
        transform={`scale(${scale}) translate(${-canvas / 2} ${-canvas / 2})`}
      />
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
    <svg className={styles.noteIcon} viewBox="0 0 24 24" aria-hidden="true">
      <path d={NOTE_SHEET.sheet} />
      <path d={NOTE_SHEET.fold + NOTE_SHEET.writing} />
    </svg>
  );
}
