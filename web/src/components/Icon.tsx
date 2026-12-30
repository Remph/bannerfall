import type { SVGProps } from 'react';
import { MEDIEVAL_FILLS, MEDIEVAL_ICONS } from './medievalIcons';
import { PLAIN_SIGNS } from './plainSigns';

/** 'wood' | 'clay' | … | 'close': the medieval icons (everything with a picture of its own) and the plain signs. */
export type IconName = keyof typeof MEDIEVAL_ICONS | keyof typeof PLAIN_SIGNS;

type IconProps = SVGProps<SVGSVGElement> & { name: IconName };

/** How much of each side of the 512 canvas the medieval icons leave out: they keep a margin there, the signs hardly any. */
const MEDIEVAL_CROP = 24;

/** The part of the 24 canvas a sign shows, where it isn't all of it: the warning is small without its circle. */
const SIGN_VIEW: Partial<Record<IconName, string>> = { alert: '5 5 14 14' };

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
  return (
    <svg
      viewBox={SIGN_VIEW[name] ?? '0 0 24 24'}
      width="1em"
      height="1em"
      aria-hidden="true"
      focusable="false"
      {...svgProps}
    >
      <path
        d={PLAIN_SIGNS[name]}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
