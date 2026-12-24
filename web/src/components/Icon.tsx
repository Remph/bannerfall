import type { ReactNode, SVGProps } from 'react';
import { MEDIEVAL_FILLS, MEDIEVAL_ICONS } from './medievalIcons';

/**
 * The plain signs (05-frontend §8): arrows, plus, close, the settings rows. Everything with a picture of its own
 * is a medieval silhouette in `medievalIcons.ts`. Lines in `currentColor`, so they take the text colour of their
 * parent. Each entry: viewBox size + drawing.
 */
const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const signs = {
  tag: [
    16,
    <>
      <path d="M2.5 8.2 V3.5 A1 1 0 0 1 3.5 2.5 H8.2 L13.5 7.8 L8.3 13 Z" {...stroke} strokeWidth={1.5} />
      <circle cx="5.6" cy="5.6" r="1" fill="currentColor" />
    </>,
  ],
  pencil: [16, <path d="M3 13 L3.5 10.5 L10.5 3.5 L12.5 5.5 L5.5 12.5 Z" {...stroke} strokeWidth={1.5} />],
  /** Troops walking home (a returning movement). */
  returning: [24, <path d="M19 19 V12 A5 5 0 0 0 14 7 H5 M9 3 L5 7 L9 11" {...stroke} strokeWidth={2.4} />],
  more: [
    24,
    <>
      <circle cx="5" cy="12" r="2" fill="currentColor" />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
      <circle cx="19" cy="12" r="2" fill="currentColor" />
    </>,
  ],
  /** A cogwheel (spokes alone read as a sun, like a light/dark switch). */
  settings: [
    24,
    <>
      <path
        d="M18.9 9.9 L21.4 10 L21.4 14 L18.9 14.1 L18.4 15.4 L20.1 17.2 L17.2 20.1 L15.4 18.4 L14.1 18.9 L14 21.4 L10 21.4 L9.9 18.9 L8.6 18.4 L6.8 20.1 L3.9 17.2 L5.6 15.4 L5.1 14.1 L2.6 14 L2.6 10 L5.1 9.9 L5.6 8.6 L3.9 6.8 L6.8 3.9 L8.6 5.6 L9.9 5.1 L10 2.6 L14 2.6 L14.1 5.1 L15.4 5.6 L17.2 3.9 L20.1 6.8 L18.4 8.6 Z"
        {...stroke}
        strokeWidth={1.6}
      />
      <circle cx="12" cy="12" r="3" {...stroke} strokeWidth={1.8} />
    </>,
  ],
  /** "Centre on my village" on the map. */
  locate: [
    24,
    <>
      <circle cx="12" cy="12" r="6.5" {...stroke} strokeWidth={1.8} />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
      <path d="M12 2 V5 M12 19 V22 M2 12 H5 M19 12 H22" {...stroke} strokeWidth={1.8} />
    </>,
  ],
  /** The movement lines on the map: solid behind the troops, dotted ahead. */
  route: [
    24,
    <>
      <path d="M3.5 20.5 L9.5 14.5" {...stroke} strokeWidth={2.2} />
      <circle cx="12" cy="12" r="2.8" fill="currentColor" />
      <path d="M15.5 8.5 L15.51 8.49 M18 6 L18.01 5.99 M20.5 3.5 L20.51 3.49" {...stroke} strokeWidth={2.4} />
    </>,
  ],
  /** The map's layers: two sheets stacked on a third. */
  layers: [
    24,
    <>
      <path d="M12 3.5 L21 8.5 L12 13.5 L3 8.5 Z" {...stroke} strokeWidth={1.8} />
      <path d="M3 12.5 L12 17.5 L21 12.5 M3 16.5 L12 21.5 L21 16.5" {...stroke} strokeWidth={1.8} />
    </>,
  ],
  /** The overview map: the map with the visible part as a small rectangle. */
  overview: [
    24,
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2" {...stroke} strokeWidth={1.8} />
      <rect x="10" y="8" width="7" height="6" fill="currentColor" />
      <path d="M6.5 16.5 H8.5 M6.5 7 H7.5" {...stroke} strokeWidth={1.8} />
    </>,
  ],
  info: [24, <path d="M12 11 V17 M12 7 V7.5 M3 12 A9 9 0 1 0 21 12 A9 9 0 1 0 3 12" {...stroke} strokeWidth={2} />],
  // a warning: something went wrong or needs a look
  alert: [24, <path d="M12 4 V14 M12 19 V19.5" {...stroke} strokeWidth={3} />],
  // a building that is not there yet
  hammer: [24, <path d="M5 20 L13 11 M10 5 L18.5 13.5 M9 8 L13 4 L20 11 L16 15 Z" {...stroke} strokeWidth={2} />],
  lock: [
    24,
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" {...stroke} strokeWidth={2} />
      <path d="M8 11 V8 A4 4 0 0 1 16 8 V11" {...stroke} strokeWidth={2} />
    </>,
  ],
  /** The source code: angle brackets. */
  code: [24, <path d="M8 7 L3 12 L8 17 M16 7 L21 12 L16 17 M13.5 5 L10.5 19" {...stroke} strokeWidth={2} />],
  /** A link that leaves the game: a box with an arrow pointing out of it. */
  external: [24, <path d="M14 4 H20 V10 M20 4 L11 13 M18 14 V20 H4 V6 H10" {...stroke} strokeWidth={2} />],
  chevronLeft: [24, <path d="M15 6 L9 12 L15 18" {...stroke} strokeWidth={2} />],
  chevronRight: [24, <path d="M9 6 L15 12 L9 18" {...stroke} strokeWidth={2} />],
  chevronUp: [24, <path d="M6 15 L12 9 L18 15" {...stroke} strokeWidth={2} />],
  chevronDown: [24, <path d="M6 9 L12 15 L18 9" {...stroke} strokeWidth={2} />],
  close: [24, <path d="M6 6 L18 18 M18 6 L6 18" {...stroke} strokeWidth={2} />],
  /** A finished order. */
  check: [24, <path d="M5 12.5 L10 17.5 L19 7" {...stroke} strokeWidth={2.4} />],
  plus: [24, <path d="M12 5 V19 M5 12 H19" {...stroke} strokeWidth={2} />],
  minus: [24, <path d="M5 12 H19" {...stroke} strokeWidth={2} />],
  /** Sending a report to other players: a paper plane. */
  send: [24, <path d="M3.5 11 L20.5 3.5 L13 20.5 L11 13 Z M11 13 L20.5 3.5" {...stroke} strokeWidth={1.8} />],
  /** Loot: a tied sack. */
  sack: [
    16,
    <path
      d="M6.2 2.5 H9.8 L8.9 4.6 C11.6 5.6 13.5 8.4 13.5 10.8 C13.5 12.9 11.4 13.8 8 13.8 C4.6 13.8 2.5 12.9 2.5 10.8 C2.5 8.4 4.4 5.6 7.1 4.6 Z M6.6 4.6 H9.4"
      {...stroke}
      strokeWidth={1.4}
    />,
  ],
  /** The night bonus: a crescent. */
  moon: [16, <path d="M10.5 2.5 A5.75 5.75 0 1 0 13.5 11.5 A4.5 4.5 0 0 1 10.5 2.5 Z" {...stroke} strokeWidth={1.4} />],
  /** Push notifications: a bell. */
  bell: [
    24,
    <>
      <path d="M6 16.5 V11 A6 6 0 0 1 18 11 V16.5 L19.5 18.5 H4.5 Z" {...stroke} strokeWidth={1.8} />
      <path d="M10 21 H14" {...stroke} strokeWidth={1.8} />
    </>,
  ],
  /** Deleting a report. */
  trash: [
    24,
    <path
      d="M4 7 H20 M9 7 V4 H15 V7 M6.5 7 L7.5 20 H16.5 L17.5 7 M10 11 V16 M14 11 V16"
      {...stroke}
      strokeWidth={1.8}
    />,
  ],
} satisfies Record<string, [number, ReactNode]>;

/** 'wood' | 'clay' | … | 'close': the medieval icons and the signs above. */
export type IconName = keyof typeof MEDIEVAL_ICONS | keyof typeof signs;

type IconProps = SVGProps<SVGSVGElement> & { name: IconName };

/** How much of each side of the 512 canvas the medieval icons leave out: they keep a margin there, the signs hardly any. */
const MEDIEVAL_CROP = 24;

const isMedieval = (name: IconName): name is keyof typeof MEDIEVAL_ICONS => name in MEDIEVAL_ICONS;

/** Decorative by default (aria-hidden): put the meaning into text next to it or into an aria-label. */
export function Icon({ name, ...svgProps }: IconProps) {
  if (isMedieval(name)) {
    return (
      <svg
        viewBox={`${MEDIEVAL_CROP} ${MEDIEVAL_CROP} ${512 - 2 * MEDIEVAL_CROP} ${512 - 2 * MEDIEVAL_CROP}`}
        width="1em"
        height="1em"
        overflow="visible"
        aria-hidden="true"
        focusable="false"
        {...svgProps}
      >
        <path d={MEDIEVAL_ICONS[name]} fill={MEDIEVAL_FILLS[name] ?? 'currentColor'} />
      </svg>
    );
  }
  const [size, drawing] = signs[name];
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width="1em" height="1em" aria-hidden="true" focusable="false" {...svgProps}>
      {drawing}
    </svg>
  );
}
