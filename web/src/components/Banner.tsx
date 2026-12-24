import { isStandard, type BannerType } from '../game/gameData';
import { useT } from '../i18n';
import { EMBLEMS, POINTED, STAR, SWALLOWTAIL } from './bannerParts';

/**
 * The look of a banner (02-game-rules §21.10): a cloth on a bar, a swallowtail for the village banners and a
 * pointed one for the paladin's standards (§21.18). The type reads from the emblem and the cloth's colour, the
 * tier without colour from one to three stars, the width of the rim and the tip on the bar. The colours stay the
 * same in dark mode; the dark outline carries the shapes.
 */

const INK = '#1b2a21';
const EMBLEM = '#fffaf0';

/** The colour of the cloth per type: green, brown, blue, crimson, slate, teal, amber, plum, ivory. */
const FIELDS: Record<BannerType, string> = {
  HARVEST: '#3f7a4a',
  BUILDERS: '#85592f',
  DRILL: '#3c6aa8',
  WAR: '#a8372a',
  BULWARK: '#5d6b7a',
  HASTE: '#2a8584',
  TREASURY: '#b9852a',
  PLUNDER: '#7a4a7a',
  OATH: '#efe6cf',
  // the standards: darker cloths, the emblem names the troops it serves
  SPEAR_STANDARD: '#2f5d50',
  SWORD_STANDARD: '#4a4f8c',
  AXE_STANDARD: '#8c2f39',
  LANCE_STANDARD: '#2f6f93',
  KNIGHT_STANDARD: '#3a3633',
  RAM_STANDARD: '#6b4a2b',
  SIEGE_STANDARD: '#6f6428',
};

/** The metal of a tier: bronze, silver, gold. */
const METALS = ['#c98048', '#c9d1d8', '#f6c843'] as const;

const WIDTH = 48;
const HEIGHT = 60;
/**
 * Where the emblem's middle and the stars sit, and how far the stars are apart. `drop` lowers the
 * outer two of three stars: on the swallowtail they follow the notch, so that the middle one clears
 * its point.
 */
const WAR_PLACES = { emblem: 24.8, stars: 36.8, apart: 6.2, drop: 1.7 } as const;
const STANDARD_PLACES = { emblem: 23.9, stars: 40.2, apart: 6, drop: 0 } as const;

interface BannerProps {
  type: BannerType;
  /** 1–3 (anything else is drawn as the nearest). */
  tier: number;
  /** Width in px: 20 in lists and reports, 56 on the Banner Hall page, 96 in the stash. The height follows. */
  size?: number;
  /** Greyed out: the banner is dormant (the village has no Banner Hall). */
  dormant?: boolean;
  /**
   * Hidden from screen readers, for a banner whose name is written right next to it: otherwise the
   * name would be read twice.
   */
  decorative?: boolean;
}

/**
 * `<Banner type="WAR" tier={2} />`: an image labelled "War banner, tier II"; with `decorative`, an
 * image screen readers skip.
 */
export function Banner({ type, tier, size = 56, dormant = false, decorative = false }: BannerProps) {
  const t = useT();
  const level = Math.min(3, Math.max(1, Math.round(tier)));
  const field = FIELDS[type];
  const metal = METALS[level - 1];
  const standard = isStandard(type);
  const { cloth, bar, tip, line, inside } = standard ? POINTED : SWALLOWTAIL;
  const places = standard ? STANDARD_PLACES : WAR_PLACES;
  const hanger = level === 3 ? bar + tip : bar;
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      width={size}
      height={(size * HEIGHT) / WIDTH}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : t.banners.label(t.banners.types[type], level)}
      aria-hidden={decorative || undefined}
      style={dormant ? { opacity: 0.45, filter: 'grayscale(0.7)' } : undefined}
      focusable="false"
      strokeLinejoin="round"
    >
      <path d={hanger + cloth} fill="none" stroke={INK} strokeWidth="2.6" />
      <path d={hanger} fill={metal} />
      {level === 1 ? (
        <>
          <path d={cloth} fill={field} />
          <path d={line} fill="none" stroke={metal} strokeWidth="1.3" />
        </>
      ) : (
        <>
          <path d={cloth} fill={metal} />
          <path d={inside[level === 2 ? 0 : 1]} fill={field} />
        </>
      )}
      <path
        d={EMBLEMS[type]}
        transform={`translate(${WIDTH / 2} ${places.emblem})`}
        fill={EMBLEM}
        stroke={INK}
        strokeWidth="1.9"
        paintOrder="stroke"
      />
      {Array.from({ length: level }, (_, index) => (
        <path
          key={index}
          d={STAR}
          transform={`translate(${WIDTH / 2 + (index - (level - 1) / 2) * places.apart} ${places.stars + (level === 3 && index !== 1 ? places.drop : 0)})`}
          fill={metal}
          stroke={INK}
          strokeWidth="1.5"
          paintOrder="stroke"
        />
      ))}
    </svg>
  );
}
