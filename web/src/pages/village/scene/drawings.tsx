/*
 * The sixteen buildings of the village picture, put together from drawings by human artists (buildingParts.ts,
 * plantParts.ts). Each has three looks (up to a third of its maximum level, up to two thirds, above) and small
 * extras that come with the steps in between (a flag, a fence, a barrel …), so it keeps changing as it grows
 * (growth.ts). Units: a building's spot is 0, 0, the middle of its front edge; up is negative y.
 */
import type { ReactNode } from 'react';
import type { BuildingType } from '../../../game/gameData';
import { BUILDING_PARTS as B } from './buildingParts';
import type { Growth } from './growth';
import { Part, type Ink } from './Part';
import { PLANT_PARTS as P } from './plantParts';
import { RALLY_SHAPES } from './rallyShapes';
import s from './VillageScene.module.css';

type Drawing = (growth: Growth) => ReactNode;

/** A pennant whose pole stands at x, y. Sways (`wave`) unless motion is reduced. */
function Flag({ x, y, h = 20, ink = 'green' }: { x: number; y: number; h?: number; ink?: Ink }) {
  return (
    <>
      <Part of={B.pole} x={x} y={y} h={h} />
      <g className={s.wave} style={{ transformOrigin: `${x}px ${y - h * 0.7}px` }}>
        <Part of={B.cloth} x={x + h * 0.54} y={y - h * 0.42} h={h * 0.54} inks={{ green: ink }} />
      </g>
    </>
  );
}

/** Smoke above a chimney whose top is at x, y: three puffs that swell and fade (still with reduced motion). */
function Smoke({ x, y, size = 1 }: { x: number; y: number; size?: number }) {
  return (
    <g className={s.smoke}>
      <circle className={s.puff1} cx={x} cy={y - 6 * size} r={5 * size} />
      <circle className={s.puff2} cx={x + 4 * size} cy={y - 16 * size} r={6 * size} />
      <circle className={s.puff3} cx={x - 1 * size} cy={y - 28 * size} r={7 * size} />
    </g>
  );
}

/** Where the drawn house has its chimney's top, as shares of its width. */
const CHIMNEY = { x: -0.27, y: 0.94 };

function Headquarters({ look, step }: Growth) {
  if (look === 0) {
    return (
      <>
        <Part of={B.villageHall} h={92} />
        {step >= 1 && <Part of={P.fence} x={-50} w={24} />}
      </>
    );
  }
  return (
    <>
      {step >= 2 && <Part of={B.house} x={-61} w={look === 1 ? 34 : 40} />}
      {step >= 3 && <Part of={B.house} x={63} w={look === 1 ? 34 : 40} />}
      <Part of={look === 1 ? B.gatehouse : B.castle} w={100} />
      {step >= 4 && <Flag x={-1} y={-99} h={22} />}
      {step >= 5 && (
        <>
          <Part of={B.barrel} x={-32} y={3} h={14} />
          <Part of={B.crate} x={34} y={3} h={14} />
        </>
      )}
    </>
  );
}

function Barracks({ look, step }: Growth) {
  if (look === 0) {
    return (
      <>
        <Part of={B.tent} x={-16} w={58} />
        {step >= 1 && <Part of={B.tent} x={26} w={42} />}
      </>
    );
  }
  const w = look === 1 ? 92 : 100;
  return (
    <>
      {step >= 4 && <Part of={B.tent} x={65} w={34} />}
      {look === 2 && <Part of={B.swords} y={-w * 0.47} w={w * 0.6} />}
      <Part of={B.barracks} w={w} />
      {step >= 2 && <Flag x={-w * 0.37} y={-w * 0.63} />}
      {step >= 3 && <Flag x={w * 0.29} y={-w * 0.63} />}
      {step >= 5 && <Part of={B.barrel} x={-59} h={16} />}
    </>
  );
}

function Stable({ look, step }: Growth) {
  const barn = [
    { x: 0, w: 58 },
    { x: 0, w: 70 },
    { x: -8, w: 78 },
  ][look] ?? { x: 0, w: 58 };
  const fence = barn.x + barn.w / 2 + 17;
  return (
    <>
      <Part of={B.barn} {...barn} />
      {step >= 1 && <Part of={P.fence} x={fence} w={28} />}
      {step >= 2 && <Part of={B.wheat} x={barn.x - barn.w / 2 - 12} h={24} />}
      {step >= 4 && <Part of={P.fence} x={fence + 26} w={28} />}
      {step >= 5 && <Part of={B.barrel} x={fence + 2} y={5} h={15} />}
    </>
  );
}

function Workshop({ look, step }: Growth) {
  const w = [60, 66, 72][look] ?? 60;
  return (
    <>
      <Part of={B.workshop} x={look === 0 ? 0 : 4} w={w} />
      {step >= 4 && <Flag x={3} y={-w * 0.97} ink="gold" />}
      {look === 0 && step >= 1 && <Part of={B.wheel} x={-40} w={22} />}
      {look === 1 && <Part of={B.catapult} x={-50} w={44} flip />}
      {look === 2 && <Part of={B.trebuchet} x={-56} w={56} />}
      {look > 0 && step >= 2 && <Part of={B.wheel} x={-12} y={3} w={18} />}
      {step >= 5 && <Part of={B.crate} x={22} y={3} h={14} />}
    </>
  );
}

function Academy() {
  return <Part of={B.temple} w={84} />;
}

function Smithy({ look, step }: Growth) {
  const house = { w: [52, 60, 70][look] ?? 52, x: [-10, -16, -21][look] ?? -10 };
  return (
    <>
      {/* the house's own chimney */}
      <Smoke x={house.x + house.w * CHIMNEY.x} y={-house.w * CHIMNEY.y} size={0.8} />
      <Part of={B.house} {...house} inks={{ roof: 'slate', plaster: 'stone' }} />
      {step >= 5 && <Part of={B.crate} x={[8, 3, 0][look] ?? 8} y={3} h={14} />}
      {look === 0 && step >= 1 && <Part of={B.anvil} x={32} w={26} />}
      {look === 1 && (
        <>
          <Part of={B.forge} x={30} w={34} />
          <Part of={B.anvil} x={-54} w={24} />
        </>
      )}
      {look === 2 && (
        <>
          <Part of={B.forge} x={31} w={42} />
          <Part of={B.anvil} x={-65} w={28} />
        </>
      )}
      {look > 0 && step >= 2 && <Part of={B.barrel} x={look === 1 ? 57 : 60} h={18} />}
    </>
  );
}

/** The game's own banner on its pole, as on the game's icon. */
function RallyPoint() {
  const { bar, cloth, trim, field, pole, knob, stakes } = RALLY_SHAPES;
  return (
    <>
      <ellipse className={s.pavingEdge} cx={0} cy={-6} rx={46} ry={15} />
      <ellipse className={s.paving} cx={0} cy={-7} rx={42} ry={12} />
      <path className={s.edge} style={{ strokeWidth: 1.6 }} d={stakes + pole + knob} />
      <path className={`${s.flat} ${s.bannerWood}`} d={stakes + pole} />
      <path className={`${s.flat} ${s.bannerGold}`} d={knob} />
      <g className={s.wave} style={{ transformOrigin: '0px -58px' }}>
        <path className={s.edge} style={{ strokeWidth: 1.6 }} d={bar + cloth} />
        <path className={`${s.flat} ${s.bannerGold}`} d={bar} />
        <path className={`${s.flat} ${s.bannerRed}`} d={cloth} />
        <path className={`${s.flat} ${s.bannerGold}`} d={trim} />
        <path className={`${s.flat} ${s.bannerRed}`} d={field} />
      </g>
    </>
  );
}

type Goods = 'barrel' | 'crate';

function Stall({ x, w, ink, goods }: { x: number; w: number; ink: Ink; goods: readonly [Goods, Goods] }) {
  return (
    <>
      <Part of={B.stallPosts} x={x} w={w * 0.86} />
      {goods.map((kind, side) => (
        <Part key={side} of={B[kind]} x={x + (side === 0 ? -0.2 : 0.17) * w} h={w * (kind === 'crate' ? 0.3 : 0.34)} />
      ))}
      <Part of={B.awning} x={x} y={-w / 2} w={w} inks={{ red: ink }} />
    </>
  );
}

function Market({ look, step }: Growth) {
  const half = [25, 55, 78][look] ?? 25;
  return (
    <>
      {step >= 4 && <Flag x={-28} y={-40} ink="gold" />}
      {step >= 5 && <Flag x={26} y={-40} ink="gold" />}
      {look === 0 && <Stall x={0} w={50} ink="red" goods={['crate', 'barrel']} />}
      {look === 1 && (
        <>
          <Stall x={-28} w={50} ink="red" goods={['crate', 'barrel']} />
          <Stall x={30} w={50} ink="gold" goods={['barrel', 'barrel']} />
        </>
      )}
      {look === 2 && (
        <>
          <Stall x={-54} w={48} ink="green" goods={['barrel', 'barrel']} />
          <Stall x={54} w={48} ink="gold" goods={['crate', 'barrel']} />
          <Stall x={0} w={54} ink="red" goods={['crate', 'crate']} />
        </>
      )}
      {look < 2 && step >= 1 && <Part of={B.crate} x={half + 11} h={15} />}
      {look < 2 && step >= 2 && <Part of={B.barrel} x={-half - 9} h={16} />}
    </>
  );
}

function Woodcutter({ look, step }: Growth) {
  const cabin = [
    { x: -14, w: 52 },
    { x: -16, w: 58 },
    { x: -18, w: 64 },
  ][look] ?? { x: -14, w: 52 };
  const logs = [32, 42, 50][look] ?? 32;
  return (
    <>
      <Part of={B.cabin} {...cabin} />
      {step >= 1 && <Part of={B.stump} x={cabin.x - cabin.w / 2 - 12} w={28} />}
      <Part of={B.logs} x={34 + 5 * look} w={logs} />
      {step >= 5 && <Part of={B.logs} x={14} y={4} w={24} />}
    </>
  );
}

function ClayPit({ look, step }: Growth) {
  const pit = [
    { x: 0, w: 66 },
    { x: -12, w: 74 },
    { x: -14, w: 82 },
  ][look] ?? { x: 0, w: 66 };
  return (
    <>
      <Part of={B.pit} {...pit} />
      {step >= 1 && <Part of={B.bricks} x={[44, 42, 46][look] ?? 44} w={[24, 34, 38][look] ?? 24} />}
      {step >= 3 && <Part of={B.bricks} x={34} y={6} w={26} />}
      {step >= 5 && <Part of={B.bricks} x={62} y={7} w={24} />}
    </>
  );
}

function IronMine({ look, step }: Growth) {
  const mountain = [
    { x: 0, w: 70 },
    { x: -10, w: 82 },
    { x: -14, w: 92 },
  ][look] ?? { x: 0, w: 70 };
  return (
    <>
      <Part of={B.mountain} {...mountain} />
      {step >= 1 && <Part of={B.wagon} x={[42, 40, 48][look] ?? 42} w={[26, 34, 38][look] ?? 26} />}
      {step >= 3 && <Part of={B.oreHeap} x={mountain.x - mountain.w / 2 - 2} y={2} w={24} />}
      {step >= 5 && <Part of={B.oreHeap} x={-44} y={6} w={28} />}
    </>
  );
}

function Farm({ look, step }: Growth) {
  if (look === 0) {
    return (
      <>
        <Smoke x={12 + 44 * CHIMNEY.x} y={-44 * CHIMNEY.y} size={0.7} />
        <Part of={B.house} x={12} w={44} inks={{ roof: 'thatch' }} />
        <Part of={B.wheat} x={-26} h={34} />
        {step >= 1 && <Part of={B.sheep} x={50} w={24} />}
      </>
    );
  }
  return (
    <>
      <Part of={B.windmill} x={look === 1 ? 18 : 22} w={look === 1 ? 60 : 64} />
      {look === 1 ? <Part of={B.wheat} x={-28} h={38} /> : <Part of={B.granary} x={-34} w={60} />}
      {step >= 4 ? <Part of={B.cow} x={65} y={2} w={32} flip /> : <Part of={B.sheep} x={62} w={26} />}
      {step >= 5 && <Part of={B.sheep} x={42} y={7} w={22} />}
    </>
  );
}

function Warehouse({ look, step }: Growth) {
  const store = [
    { x: 0, w: 54 },
    { x: -4, w: 64 },
    { x: -6, w: 72 },
  ][look] ?? { x: 0, w: 54 };
  return (
    <>
      <Part of={B.storehouse} {...store} />
      {look === 0 && step >= 1 && <Part of={B.barrel} x={37} h={18} />}
      {look === 1 && <Part of={B.barrels} x={48} w={38} />}
      {look === 2 && <Part of={B.barrels} x={52} w={44} />}
      {step >= 2 && <Part of={B.crate} x={store.x - store.w / 2 + 2} y={3} h={14} />}
      {step >= 4 && <Part of={B.crate} x={store.x + store.w / 2 - 4} y={4} h={14} />}
    </>
  );
}

function HidingPlace({ look, step }: Growth) {
  return (
    <>
      <Part of={P.bush} x={-24 - 4 * look} w={30 + 4 * look} />
      <Part of={B.burrow} x={6} w={[36, 46, 54][look] ?? 36} />
      {step >= 2 && <Part of={P.bush} x={36 + 3 * look} y={2} w={[20, 24, 30][look] ?? 20} />}
      {step >= 5 && <Part of={P.bush} x={-12} y={4} w={20} />}
    </>
  );
}

function BannerHall({ look }: Growth) {
  const w = [86, 96, 108][look] ?? 86;
  const pillars = look === 1 ? { h: 36, x: 54, inks: {} } : { h: 42, x: 60, inks: { bannerRed: 'green' } as const };
  return (
    <>
      <Part of={B.longhouse} w={w} />
      {look > 0 &&
        [-pillars.x, pillars.x].map((x) => <Part key={x} of={B.banner} x={x} h={pillars.h} inks={pillars.inks} />)}
      {look === 2 && <Flag x={-1} y={-73} ink="gold" />}
    </>
  );
}

/** The gate in the palisade; the stakes themselves are drawn with the wall (VillageScene). */
function Gate({ look, step }: Growth) {
  return (
    <>
      {look > 0 &&
        [-1, 1].map((side) =>
          look === 1 ? (
            <Part key={side} of={B.watchtower} x={side * 40} h={62} />
          ) : (
            <Part key={side} of={B.tower} x={side * 38} w={34} />
          ),
        )}
      {step >= 4 && (look === 1 ? [-43, 41] : [-39, 37]).map((x) => <Flag key={x} x={x} y={-50} />)}
      <Part of={B.gate} w={look === 0 ? 56 : 54} />
    </>
  );
}

const drawings: Record<BuildingType, Drawing> = {
  HEADQUARTERS: Headquarters,
  BARRACKS: Barracks,
  STABLE: Stable,
  WORKSHOP: Workshop,
  BANNER_HALL: BannerHall,
  ACADEMY: Academy,
  SMITHY: Smithy,
  RALLY_POINT: RallyPoint,
  MARKET: Market,
  WOODCUTTER: Woodcutter,
  CLAY_PIT: ClayPit,
  IRON_MINE: IronMine,
  FARM: Farm,
  WAREHOUSE: Warehouse,
  HIDING_PLACE: HidingPlace,
  WALL: Gate,
};

/** Where the scaffolding stands while a building is being upgraded: its left edge, in drawing units. */
const scaffoldAt: Record<BuildingType, number> = {
  HEADQUARTERS: -58,
  BARRACKS: -62,
  STABLE: -42,
  WORKSHOP: -50,
  BANNER_HALL: -48,
  ACADEMY: -46,
  SMITHY: -42,
  RALLY_POINT: -44,
  MARKET: -62,
  WOODCUTTER: -44,
  CLAY_PIT: -52,
  IRON_MINE: -58,
  FARM: -8,
  WAREHOUSE: -38,
  HIDING_PLACE: -24,
  WALL: -48,
};

/** A building's drawing at its growth (the wall's is its gate). */
export function BuildingDrawing({ type, growth }: { type: BuildingType; growth: Growth }) {
  return drawings[type](growth);
}

/** Poles, planks and a hammer that taps (unless motion is reduced), at the building's left side or on its plot. */
export function Scaffold({ type, onPlot = false }: { type: BuildingType; onPlot?: boolean }) {
  // a building going up from level 0 has no walls yet: the scaffold stands on the middle of its plot
  const x = onPlot ? -11 : scaffoldAt[type];
  const poles = `M${x} 2 V -50 M${x + 22} 2 V -50 M${x - 3} -16 H ${x + 25} M${x - 3} -34 H ${x + 25} M${x} -16 L ${x + 22} -34`;
  return (
    <g>
      <path className={s.scaffoldEdge} d={poles} />
      <path className={s.scaffold} d={poles} />
      <g className={s.hammer} style={{ transformOrigin: `${x + 16}px -36px` }}>
        <Part of={B.hammer} x={x + 11} y={-36} h={18} flip />
      </g>
    </g>
  );
}

/** A building not built yet: a dashed plot with a plus. */
export function Plot() {
  return (
    <>
      <rect className={s.plot} x={-34} y={-30} width={68} height={30} rx={6} />
      <path className={s.plotPlus} d="M0 -22 V -8 M-7 -15 H 7" />
    </>
  );
}
