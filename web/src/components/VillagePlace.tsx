import { formatCoords } from '../game/format';
import { useT } from '../i18n';
import styles from './VillagePlace.module.css';

interface VillagePlaceProps {
  village: { name: string; x: number; y: number };
  /** The level of the building the page is about; nothing on pages of several buildings. */
  level?: number;
}

/**
 * The line under the title of every village page (newcomer review 2026-12, finding 05): the village,
 * its coordinates and, on a building's own page, the building's level: "Wulfsburg (53|34) · Lv 3".
 * What else a page says about itself goes on its own line below.
 */
export function VillagePlace({ village, level }: VillagePlaceProps) {
  const t = useT();
  const place = `${village.name} ${formatCoords(village.x, village.y)}`;
  return <p className={styles.place}>{level === undefined ? place : `${place} · ${t.village.level(level)}`}</p>;
}
