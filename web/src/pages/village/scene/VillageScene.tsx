import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { Link } from 'react-router';
import type { BuildOrder } from '../../../api/queries/buildings';
import type { Village } from '../../../api/queries/villages';
import { hasStarted } from '../../../game/buildQueue';
import { buildingTypes, type BuildingType } from '../../../game/gameData';
import { useGameNow } from '../../../game/useServerTime';
import { useT } from '../../../i18n';
import { buildingTarget } from '../buildingTarget';
import { Casting } from './casting';
import { BuildingDrawing, Plot, Scaffold } from './drawings';
import { growthOf } from './growth';
import type { SceneLayout } from './layouts';
import { palisade } from './palisade';
import { Part } from './Part';
import { ConstructionPlate, Plate } from './Plate';
import { levelLabel } from './plates';
import { PLANT_PARTS } from './plantParts';
import s from './VillageScene.module.css';

/** How far below its spot a building's plate hangs (the gate's a little less: it stands on the wall). */
const PLATE_DROP = 8;
const GATE_PLATE_DROP = 6;

/**
 * One sun, standing in the header behind the village: everything that stands up throws its own
 * outline on the ground, flattened and leaning towards the viewer (Horizont).
 */
const CAST = 'matrix(1 0 -0.36 -0.5 0 0)';
/** Dug into the ground or part of the wall: nothing to throw a shadow. */
const NO_CAST: ReadonlySet<BuildingType> = new Set(['CLAY_PIT', 'WALL']);
/**
 * Buildings with lit windows or a fire: at night each throws a pool of warm light on the ground
 * (its middle and half width in the drawing's units).
 */
const LIGHT: Partial<Record<BuildingType, { x: number; r: number }>> = {
  HEADQUARTERS: { x: 0, r: 58 },
  SMITHY: { x: 8, r: 46 },
  WOODCUTTER: { x: -16, r: 34 },
  HIDING_PLACE: { x: 6, r: 28 },
};

/**
 * The buildings of a village as one picture (05-frontend, *Village picture*): every building drawn
 * at its spot inside or outside a palisade, growing with its level, each one a link to its screen
 * like the list. Drawn back to front: the back half of the wall, then trees and buildings from the
 * top down, the front half of the wall with the gate, and the plates on top.
 */
export function VillageScene({
  village,
  layout,
  bannersOn,
  hallOn,
}: {
  village: Village;
  layout: SceneLayout;
  /** The world's banners: without them the Banner Hall opens its recruiting tab. */
  bannersOn: boolean;
  /** Whether the world lets a Banner Hall be built (`bannerHallAvailable`). */
  hallOn: boolean;
}) {
  const t = useT();
  const [focused, setFocused] = useState<BuildingType | null>(null);
  const levelOf = (type: BuildingType) => village.buildings[type] ?? 0;
  // a world without banners and paladins has no use for the Banner Hall: left out unless one stands there
  // (as in the list)
  const shown = buildingTypes.filter((type) => type !== 'BANNER_HALL' || hallOn || levelOf(type) > 0);
  const running = village.buildQueue[0];
  const wallLevel = levelOf('WALL');
  const stakes = useMemo(() => palisade(layout, wallLevel), [layout, wallLevel]);

  const label = (type: BuildingType) => {
    const level = levelOf(type);
    return `${t.buildings[type]}, ${level === 0 ? t.village.notBuilt : t.village.level(level)}`;
  };
  const focusHandlers = (type: BuildingType) => ({
    onFocus: (event: FocusEvent<Element>) => setFocused(isKeyboardFocus(event.currentTarget) ? type : null),
    onBlur: () => setFocused((current) => (current === type ? null : current)),
  });

  const place = (type: BuildingType) => {
    const level = levelOf(type);
    const { x, y } = layout.spots[type];
    return (
      <Link
        key={type}
        viewTransition
        to={buildingTarget(village.id, type, level, bannersOn)}
        className={s.place}
        aria-label={label(type)}
        data-building={type}
        {...focusHandlers(type)}
      >
        <g transform={`translate(${x} ${y}) scale(${layout.scale})`}>
          <g className={s.lift}>
            {/* an invisible tap area, so a tap between the parts of a drawing still hits it */}
            <rect className={s.hit} x={-40} y={-66} width={80} height={72} />
            <Pop scope={village.id} level={level}>
              {level === 0 ? <Plot /> : <BuildingDrawing type={type} growth={growthOf(type, level)} />}
            </Pop>
            {running?.building === type && <ScaffoldWhileRunning order={running} type={type} onPlot={level === 0} />}
          </g>
        </g>
      </Link>
    );
  };

  const depthSorted = [
    ...layout.trees.map(([x, y, r]) => ({
      depth: y + r * 0.8,
      x,
      node: <Tree key={`tree-${x}-${y}`} at={[x, y, r]} />,
    })),
    ...shown
      .filter((type) => type !== 'WALL')
      .map((type) => ({ depth: layout.spots[type].y, x: layout.spots[type].x, node: place(type) })),
    // top down, and left to right on a row: also the tab order
  ].sort((a, b) => a.depth - b.depth || a.x - b.x);

  const standing = shown.filter((type) => !NO_CAST.has(type) && levelOf(type) > 0);
  const poolId = useId();
  const clearId = useId();
  const picture = useRef<SVGSVGElement>(null);
  useRestOutOfView(picture);
  const { cx, cy, rx, ry } = layout.wall;
  return (
    <svg
      ref={picture}
      className={s.scene}
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      role="group"
      aria-label={t.village.buildingsTitle}
    >
      <defs>
        <radialGradient id={poolId}>
          <stop className={s.poolCore} offset="0" />
          <stop className={s.poolEdge} offset="1" />
        </radialGradient>
        <linearGradient id={clearId}>
          <stop stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect className={s.grass} width={layout.width} height={layout.height} />
      <g className={s.mounds} aria-hidden="true">
        {layout.mounds.map(([x, y, w, h]) => (
          <path key={`${x}-${y}`} d={`M${x - w} ${y}Q${x} ${y - 2 * h} ${x + w} ${y}Z`} />
        ))}
      </g>
      <ellipse className={s.yard} cx={cx} cy={cy} rx={rx - 8} ry={ry - 8} />
      {layout.paths.map((d) => (
        <path key={d} className={s.path} d={d} style={{ strokeWidth: 14 * layout.scale + 2 }} />
      ))}
      {stakes === undefined ? (
        <ellipse className={s.wallPlot} cx={cx} cy={cy} rx={rx} ry={ry} />
      ) : (
        <>
          <ellipse className={s.wallShade} cx={cx + 3} cy={cy + 4} rx={rx} ry={ry} />
          <Stakes paths={stakes.back} scale={layout.scale} />
        </>
      )}
      <g className={s.casts} aria-hidden="true">
        {/* Nothing to see, but it makes the group one full-size surface. Without it Chromium gives the see-through
            shadows layers of their own, set off by fractions of a pixel, and the buildings drawn over them blur. A
            gradient, because a plain see-through fill is not painted at all. */}
        <rect width={layout.width} height={layout.height} style={{ fill: `url(#${clearId})` }} />
        <Casting value={true}>
          {layout.trees.map(([x, y, r]) => (
            <g key={`tree-${x}-${y}`} transform={`translate(${x} ${y + r * TREE_FOOT}) ${CAST}`}>
              <Tree at={[0, -r * TREE_FOOT, r]} kind={treeKind(x, y)} />
            </g>
          ))}
          {standing.map((type) => (
            <g
              key={type}
              data-cast={type}
              transform={`translate(${layout.spots[type].x} ${layout.spots[type].y}) ${CAST} scale(${layout.scale})`}
            >
              <BuildingDrawing type={type} growth={growthOf(type, levelOf(type))} />
            </g>
          ))}
        </Casting>
      </g>
      <g className={s.pools} aria-hidden="true">
        {standing.map((type) => {
          const light = LIGHT[type];
          return (
            light !== undefined && (
              <ellipse
                key={type}
                fill={`url(#${poolId})`}
                cx={layout.spots[type].x + light.x * layout.scale}
                cy={layout.spots[type].y + 4}
                rx={light.r * layout.scale + 10}
                ry={(light.r * layout.scale + 10) * 0.3}
              />
            )
          );
        })}
      </g>
      {depthSorted.map((item) => item.node)}
      {stakes !== undefined && <Stakes paths={stakes.front} scale={layout.scale} />}
      {shown.includes('WALL') && place('WALL')}
      <Weather width={layout.width} height={layout.height} />
      <g>
        {shown.map((type) => {
          const level = levelOf(type);
          const { x, y } = layout.spots[type];
          const plate = {
            x,
            y: y + (type === 'WALL' ? GATE_PLATE_DROP : PLATE_DROP),
            font: layout.font,
            name: t.buildings[type],
            faded: level === 0,
            to: buildingTarget(village.id, type, level, bannersOn),
            focused: focused === type,
          };
          return running?.building === type ? (
            <ConstructionPlate key={type} {...plate} order={running} level={level} />
          ) : (
            <Plate key={type} {...plate} levelText={levelLabel(level)} />
          );
        })}
      </g>
    </svg>
  );
}

/** The stakes of one half of the palisade, each over the one behind it. */
function Stakes({ paths, scale }: { paths: readonly string[]; scale: number }) {
  return (
    <g className={s.stakes} style={{ strokeWidth: 2 * scale }}>
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </g>
  );
}

const TREES = [PLANT_PARTS.pine, PLANT_PARTS.leafy, PLANT_PARTS.poplar] as const;
/** How far below its spot a tree's foot stands, and how tall it is, in its radius. */
const TREE_FOOT = 0.9;
const TREE_HEIGHT = 3;

/** The same place always grows the same tree. */
function treeKind(x: number, y: number): number {
  return (x * 7 + y * 3) % TREES.length;
}

function Tree({ at: [x, y, r], kind = treeKind(x, y) }: { at: readonly [number, number, number]; kind?: number }) {
  return <Part of={TREES[kind] ?? PLANT_PARTS.pine} x={x} y={y + r * TREE_FOOT} h={r * TREE_HEIGHT} />;
}

/** Marks the picture while it is scrolled out of the screen; the stylesheet then holds its loops. */
function useRestOutOfView(picture: RefObject<SVGSVGElement | null>) {
  useEffect(() => {
    const element = picture.current;
    if (element === null || !('IntersectionObserver' in window)) {
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      element.toggleAttribute('data-resting', entries.at(-1)?.isIntersecting === false);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [picture]);
}

/**
 * A building whose level just rose pops once (a short swell and a flash). Only a rise while the
 * picture is on screen counts: opening a village, or switching to another one, shows no pop.
 */
function Pop({ scope, level, children }: { scope: number; level: number; children: ReactNode }) {
  const [seen, setSeen] = useState({ scope, level });
  const [popping, setPopping] = useState(false);
  if (seen.scope !== scope) {
    setSeen({ scope, level });
    setPopping(false);
  } else if (seen.level !== level) {
    setSeen({ scope, level });
    setPopping(level > seen.level);
  }
  return (
    <g className={popping ? s.pop : undefined} onAnimationEnd={() => setPopping(false)}>
      {children}
    </g>
  );
}

/** Cloud shadows drifting over the village and a pair of birds crossing now and then: pure decoration. */
function Weather({ width, height }: { width: number; height: number }) {
  const drift = { '--drift': `${width + 240}px` } as CSSProperties;
  return (
    <g className={s.weather} style={drift} aria-hidden="true">
      <g className={s.cloudA} transform={`translate(-120 ${height * 0.3})`}>
        <ellipse className={s.cloud} cx={0} cy={0} rx={70} ry={22} />
        <ellipse className={s.cloud} cx={46} cy={10} rx={46} ry={16} />
        <ellipse className={s.cloud} cx={-40} cy={12} rx={38} ry={13} />
      </g>
      <g className={s.cloudB} transform={`translate(-120 ${height * 0.72})`}>
        <ellipse className={s.cloud} cx={0} cy={0} rx={56} ry={18} />
        <ellipse className={s.cloud} cx={38} cy={8} rx={36} ry={13} />
      </g>
      <g className={s.birds} transform={`translate(-30 ${height * 0.16})`}>
        {/* drawn small, then enlarged: at a phone's width they would be a dot otherwise */}
        <g transform="scale(1.8)">
          <path className={s.bird} d="M-5 0 Q-2.5 -4 0 0 Q2.5 -4 5 0" />
          <path className={s.bird} d="M9 7 Q11.5 3 14 7 Q16.5 3 19 7" style={{ animationDelay: '-0.2s' }} />
        </g>
      </g>
    </g>
  );
}

/** Scaffolding on the building whose upgrade is running (from its start; re-renders on its own). */
function ScaffoldWhileRunning({ order, type, onPlot }: { order: BuildOrder; type: BuildingType; onPlot: boolean }) {
  const now = useGameNow();
  return hasStarted(order, now) ? <Scaffold type={type} onPlot={onPlot} /> : null;
}

/** Keyboard focus gets the ring; a tap or click that focuses the link doesn't. */
function isKeyboardFocus(element: Element): boolean {
  try {
    return element.matches(':focus-visible');
  } catch {
    return true;
  }
}
