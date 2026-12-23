import { useState, type ReactNode } from 'react';
import { Link, Navigate, NavLink, useParams } from 'react-router';
import { ApiError, errorMessage } from '../../api/errors';
import {
  useEnqueueRecruitAll,
  useRecruitment,
  useRefreshWhenUnitsDone,
  type RecruitBuilding,
  type RecruitUnit,
} from '../../api/queries/recruitment';
import { useNoble, type Noble } from '../../api/queries/noble';
import { usePaladin } from '../../api/queries/paladin';
import { useRefreshWhenMovementsArrive, useTroops } from '../../api/queries/troops';
import { useVillage, type Village } from '../../api/queries/villages';
import { useWorld } from '../../api/queries/world';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { CostList } from '../../components/CostList';
import { NotBuilt } from '../../components/NotBuilt';
import { VillagePlace } from '../../components/VillagePlace';
import { DevCheats } from '../../components/DevCheats';
import { ErrorMessage } from '../../components/ErrorMessage';
import { Icon } from '../../components/Icon';
import { InfoRow } from '../../components/InfoRow';
import { UnitCountInput } from '../../components/UnitCountInput';
import { TutorialHint } from '../../components/TutorialHint';
import { Note } from '../../components/Note';
import { formatFactor, formatNumber, formatUpcoming } from '../../game/format';
import { recruitingBuildings, type RecruitingBuilding, type UnitType } from '../../game/gameData';
import { nobleUnitPrice } from '../../game/noblePrice';
import {
  MAX_RECRUIT_COUNT,
  maxAffordableOf,
  orderCost,
  sharedMax,
  totalOf,
  unitPriceFor,
  type PricedUnit,
  type TypedRow,
} from '../../game/recruitment';
import { freePaladinSlots, cappedBySlots } from '../../game/paladin';
import { projectResources, whenAffordable, type ResourceAmounts } from '../../game/resources';
import { useGameNow } from '../../game/useServerTime';
import { unitsAway, type UnitMap } from '../../game/troops';
import { useI18n, useT } from '../../i18n';
import { parseVillageId } from '../../layout/currentVillage';
import { VillageError } from '../village/VillageError';
import { DismissQueueCard } from './DismissQueueCard';
import { DismissUnit } from './DismissUnit';
import { HallTrainingCard } from './HallTrainingCard';
import { NoblePriceBody } from './NoblePrice';
import { PaladinSlots } from './PaladinSlots';
import { RecruitQueueCard } from './RecruitQueueCard';
import { RecruitTemplates } from './RecruitTemplates';
import styles from './RecruitPage.module.css';
import { parseRecruitBuilding, recruitPath } from './recruitPaths';

/**
 * /v/:villageId/recruit/:building – train units in the Barracks, Stable, Workshop, Academy or, with
 * banners or the paladin on, the Banner Hall (05-frontend §3), whose tab also trains the paladin's
 * and the banner thief's levels (Hall training).
 */
export function RecruitPage() {
  const params = useParams();
  const villageId = parseVillageId(params.villageId);
  if (villageId === undefined) {
    return <Navigate to="/" replace />;
  }
  const building = parseRecruitBuilding(params.building);
  if (building === undefined) {
    // `/v/1/recruit` (the section link) and unknown names open the barracks
    return <Navigate to={recruitPath(villageId, 'BARRACKS')} replace />;
  }
  // `key`: another village or building starts with empty count fields
  return <Recruit key={`${villageId}/${building}`} villageId={villageId} building={building} />;
}

function Recruit({ villageId, building }: { villageId: number; building: RecruitingBuilding }) {
  const t = useT();
  const village = useVillage(villageId);
  const recruitment = useRecruitment(villageId);
  const world = useWorld();
  const queueSize = world.data?.recruitQueueSize;
  // New units show up at home by themselves while this screen is open.
  useRefreshWhenUnitsDone(villageId, recruitment.data, recruitment.dataUpdatedAt, recruitment.errorUpdatedAt);
  // The units away, for each unit's total; an arrival refreshes them together with the units at home.
  const troops = useTroops(villageId);
  useRefreshWhenMovementsArrive(villageId, troops.data, troops.dataUpdatedAt, troops.errorUpdatedAt);
  const away = troops.data === undefined ? undefined : unitsAway(troops.data);

  if (village.isError) {
    return <VillageError title={t.recruit.title} error={village.error} onRetry={() => void village.refetch()} />;
  }
  if (recruitment.isError) {
    return (
      <VillageError title={t.recruit.title} error={recruitment.error} onRetry={() => void recruitment.refetch()} />
    );
  }
  if (village.isPending || recruitment.isPending) {
    return <p>{t.common.loading}</p>;
  }

  const info = recruitment.data.find((entry) => entry.building === building);
  if (info === undefined) {
    // The server leaves out the Banner Hall while banners and the paladin are switched off
    return <Navigate to={recruitPath(villageId, 'BARRACKS')} replace />;
  }
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>{t.recruit.title}</h1>
        <VillagePlace village={village.data} />
        <TutorialHint steps={['SPEARMEN']} />
      </header>
      {/* recruit templates: the same row above every building's tab */}
      <RecruitTemplates village={village.data} buildings={recruitment.data} away={away} queueSize={queueSize} />
      <BuildingTabs villageId={villageId} buildings={recruitment.data} current={building} />
      <div className={styles.layout}>
        <div className={styles.queue}>
          {info.level === 0 && <NotBuilt villageId={villageId} building={building} />}
          {/* catapults can raze the building to 0 while orders run: the server keeps training them
              and lets them be cancelled, so the queue stays as long as it has orders */}
          {(info.level > 0 || info.queue.length > 0) && (
            <RecruitQueueCard villageId={villageId} info={info} queueSize={queueSize} />
          )}
          <DismissQueueCard
            villageId={villageId}
            info={info}
            queueSize={queueSize}
            locked={village.data.incomingAttacks > 0}
          />
        </div>
        <div className={styles.units}>
          <UnitList village={village.data} info={info} queueSize={queueSize} away={away} />
          {/* Hall training: the hall trains the paladin's and the thief's levels too */}
          {building === 'BANNER_HALL' && <HallTrainingCard village={village.data} />}
        </div>
        {import.meta.env.DEV && (
          <div className={styles.dev}>
            <DevCheats villageId={villageId} />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * The recruiting buildings the server lists as tabs (links, so every building has its own URL): the
 * Barracks, Stable, Workshop and Academy, and the Banner Hall while banners or the paladin are on.
 * `replace`: switching tabs doesn't fill the browser history, "back" leaves the screen.
 */
/**
 * A tab per recruiting building the village has, or has orders in, or that is open; the ones not built
 * yet are named in one quiet line below, so day 1 doesn't show a row of "not built" tabs.
 */
function BuildingTabs(props: {
  villageId: number;
  buildings: readonly RecruitBuilding[];
  current: RecruitingBuilding;
}) {
  const { villageId, buildings, current } = props;
  const t = useT();
  const shown = (info: RecruitBuilding) => info.level > 0 || info.queue.length > 0 || info.building === current;
  const later = recruitingBuildings.filter((type) => {
    const info = buildings.find((entry) => entry.building === type);
    return info !== undefined && !shown(info);
  });
  return (
    <>
      <nav className={styles.tabs} aria-label={t.recruit.buildingsLabel}>
        {recruitingBuildings.map((type) => {
          const info = buildings.find((entry) => entry.building === type);
          if (info === undefined || !shown(info)) {
            return null;
          }
          const level = info.level;
          const orders = info.queue.length;
          return (
            <NavLink
              viewTransition
              key={type}
              to={recruitPath(villageId, type)}
              replace
              className={level === 0 ? `${styles.tab} ${styles.tabEmpty}` : styles.tab}
            >
              <span className={styles.tabIcon}>
                <Icon name={type} />
              </span>
              <span className={styles.tabName}>
                {type === 'BANNER_HALL' ? t.recruit.bannerHallTab : t.buildings[type]}
              </span>
              <span className={styles.tabLevel}>{level === 0 ? t.village.notBuilt : t.village.level(level)}</span>
              {orders > 0 && (
                <span className={styles.tabBadge}>
                  <span aria-hidden="true">{orders}</span>
                  <span className="sr-only">{t.recruit.ordersInQueue(orders)}</span>
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>
      {later.length > 0 && (
        <p className={styles.later}>
          {t.recruit.later(
            later.map((type) => (type === 'BANNER_HALL' ? t.recruit.bannerHallTab : t.buildings[type])).join(', '),
          )}{' '}
          <Link viewTransition className={styles.laterLink} to={`/v/${villageId}/hq`}>
            {t.nav.townHall}
          </Link>
        </p>
      )}
    </>
  );
}

interface UnitListProps {
  village: Village;
  info: RecruitBuilding;
  /** Orders per building (world setting); undefined while it is loading. */
  queueSize: number | undefined;
  /** The village's own units away (supporting elsewhere or on the way); undefined while loading. */
  away: UnitMap | undefined;
}

/**
 * The building's units in unit order; units whose requirements aren't met say what they need. The
 * typed counts live here, not in the rows: resources and population are shared, so every row's
 * maximum is what is left after the other rows, and "recruit all" sends every filled-in row.
 */
function UnitList({ village, info, queueSize, away }: UnitListProps) {
  const t = useT();
  const now = useGameNow();
  const enqueueAll = useEnqueueRecruitAll(village.id);
  // A paladin needs a free slot, on top of resources and population
  const paladin = usePaladin(info.units.some((unit) => unit.unit === 'PALADIN'));
  const freeSlots = paladin.data === undefined ? undefined : freePaladinSlots(paladin.data);
  // a noble's price rises with every one the player holds, also within one order (§5.7)
  const noble = useNoble(info.units.some((unit) => unit.unit === 'NOBLE'));
  const pricing = noble.data;
  const priced = (unit: RecruitUnit): PricedUnit =>
    unit.unit === 'NOBLE' && pricing !== undefined
      ? { cost: unit.cost, pop: unit.pop, priceFor: (count) => nobleUnitPrice(pricing, count) }
      : unit;
  const [counts, setCounts] = useState<Partial<Record<UnitType, number>>>({});
  const queueFull = queueSize !== undefined && info.queue.length >= queueSize;
  const dismissQueueFull = queueSize !== undefined && info.dismissQueue.length >= queueSize;
  const stock = projectResources(village, now);
  const freePop = village.population.capacity - village.population.used;
  // a refused order names its unit: that row shows the error
  const failedUnit =
    enqueueAll.error instanceof ApiError && enqueueAll.error.unit !== null ? enqueueAll.error.unit : undefined;

  const available = info.units.filter((unit) => unit.available);
  const filled = available
    .map((unit) => ({ unit, priced: priced(unit), count: counts[unit.unit] ?? 0 }))
    .filter((row) => row.count > 0);
  const typed = (except: UnitType): TypedRow[] =>
    filled
      .filter((row) => row.unit.unit !== except)
      .map((row) => ({ cost: unitPriceFor(row.priced, row.count), pop: row.unit.pop, count: row.count }));
  const freePlaces = queueSize === undefined ? undefined : queueSize - info.queue.length;
  const tooFewPlaces = freePlaces !== undefined && filled.length > freePlaces;
  // then the total fits too: each row's maximum is what the others leave
  const fits = filled.every(
    (row) =>
      row.count <=
      cappedBySlots(
        sharedMax(stock, freePop, row.priced, typed(row.unit.unit)),
        row.unit.unit === 'PALADIN' ? freeSlots : undefined,
      ),
  );
  const ready = filled.length > 0 && fits && !tooFewPlaces && !queueFull && !enqueueAll.isPending;
  const recruit = () =>
    enqueueAll.mutate(
      filled.map((row) => ({ unit: row.unit.unit, count: row.count })),
      { onSuccess: () => setCounts({}) },
    );
  const setCount = (unit: UnitType, count: number) => setCounts((current) => ({ ...current, [unit]: count }));
  // at home plus away; unknown until the troops are loaded
  const ownTotal = (unit: UnitType) =>
    away === undefined ? undefined : (village.unitsHome[unit] ?? 0) + (away[unit] ?? 0);

  return (
    <Card title={t.recruit.unitsTitle(t.buildings[info.building])}>
      {queueFull && (
        <Note sign="lock" className={styles.notice}>
          {t.recruit.queueFull}
        </Note>
      )}
      <ul className={styles.list}>
        {info.units.map((unit) =>
          unit.available ? (
            <UnitRow
              key={unit.unit}
              unit={unit}
              priced={priced(unit)}
              noble={unit.unit === 'NOBLE' ? pricing : undefined}
              village={village}
              stock={stock}
              freePop={freePop}
              others={typed(unit.unit)}
              total={ownTotal(unit.unit)}
              count={counts[unit.unit] ?? 0}
              onCount={(count) => setCount(unit.unit, count)}
              slotLimit={unit.unit === 'PALADIN' ? freeSlots : undefined}
              queueFull={queueFull}
              now={now}
              error={failedUnit === unit.unit ? enqueueAll.error : null}
              dismissQueueFull={dismissQueueFull}
              // Enter does what the button under the list does, when that button could
              onEnter={() => {
                if (ready) {
                  recruit();
                }
              }}
            />
          ) : (
            <LockedUnitRow
              key={unit.unit}
              villageId={village.id}
              unit={unit}
              noble={unit.unit === 'NOBLE' ? pricing : undefined}
              atHome={village.unitsHome[unit.unit] ?? 0}
              total={ownTotal(unit.unit)}
              dismissQueueFull={dismissQueueFull}
            />
          ),
        )}
      </ul>
      {available.length > 0 && !queueFull && (
        <RecruitAll
          rows={filled}
          stock={stock}
          freePop={freePop}
          freePlaces={tooFewPlaces ? freePlaces : undefined}
          ready={ready}
          recruiting={enqueueAll.isPending}
          // an error that names no order (e.g. no connection) is shown here
          error={enqueueAll.isError && failedUnit === undefined ? enqueueAll.error : null}
          onRecruit={recruit}
        />
      )}
    </Card>
  );
}

interface RecruitAllProps {
  /** The filled-in rows, in unit order (the order the server queues them in). */
  rows: readonly { unit: RecruitUnit; priced: PricedUnit; count: number }[];
  stock: ResourceAmounts;
  freePop: number;
  /** The free places in the building's queue, if the rows need more than that. */
  freePlaces: number | undefined;
  /** Every row fits, together with the others and into the queue. */
  ready: boolean;
  recruiting: boolean;
  error: Error | null;
  onRecruit: () => void;
}

/**
 * Below the rows: what all filled-in rows cost together and the list's one button. It needs every
 * row to fit and a free place in the queue per row; the server checks all of it again.
 */
function RecruitAll(props: RecruitAllProps) {
  const { rows, stock, freePop, freePlaces, ready, recruiting, error, onRecruit } = props;
  const { t, language } = useI18n();
  const total = totalOf(
    rows.map((row) => ({ cost: unitPriceFor(row.priced, row.count), pop: row.unit.pop, count: row.count })),
  );
  const seconds = rows.reduce((sum, row) => sum + row.unit.secondsPerUnit * row.count, 0);
  return (
    <div className={styles.all}>
      {rows.length > 0 && (
        <CostList
          label={t.recruit.allTotal(rows.length)}
          timeLabel={t.recruit.time}
          showLabel
          cost={total.cost}
          pop={total.pop}
          seconds={seconds}
          stock={stock}
          freePop={freePop}
        />
      )}
      <div className={styles.allAction}>
        {freePlaces !== undefined && <p className={styles.hint}>{t.recruit.queuePlaces(freePlaces)}</p>}
        {rows.length === 0 && <p className={styles.hint}>{t.recruit.enterCount}</p>}
        <Button type="button" disabled={!ready} onClick={onRecruit}>
          {recruiting
            ? t.recruit.recruiting
            : rows.length > 1
              ? `${t.recruit.recruitAll} (${formatNumber(rows.length, language)})`
              : // one unit, or none yet: "Recruit"
                t.recruit.recruit}
        </Button>
      </div>
      {error !== null && <ErrorMessage>{errorMessage(t, error)}</ErrorMessage>}
    </div>
  );
}

interface UnitRowProps {
  unit: RecruitUnit;
  /** What an order of this unit costs (the noble's price rises with the count). */
  priced: PricedUnit;
  /** The noble's price and rank: the row gets its info button; undefined for other units. */
  noble: Noble | undefined;
  village: Village;
  stock: ResourceAmounts;
  freePop: number;
  /** The other filled-in rows: what they cost is not available to this one. */
  others: readonly TypedRow[];
  /** All of the village's own units of this type, at home and away; undefined while loading. */
  total: number | undefined;
  count: number;
  onCount: (count: number) => void;
  /** Paladin only: the free slots, which cap the count like resources do. */
  slotLimit: number | undefined;
  queueFull: boolean;
  dismissQueueFull: boolean;
  now: number;
  error: Error | null;
  /** Enter in the count field. */
  onEnter: () => void;
}

/**
 * A unit that can be trained. The row keeps its height whatever is typed: one line of costs, per unit
 * or, once there is a count, the total in bold in the same cells, and a line kept free for why the count is
 * too much. The button is the one under the list.
 */
function UnitRow(props: UnitRowProps) {
  const {
    unit,
    priced,
    noble,
    village,
    stock,
    freePop,
    others,
    total,
    count,
    onCount,
    slotLimit,
    queueFull,
    dismissQueueFull,
    now,
    error,
    onEnter,
  } = props;
  const { t, language } = useI18n();
  // + and "max" stop at what the other filled-in rows leave
  const max = cappedBySlots(sharedMax(stock, freePop, priced, others), slotLimit);
  const aloneMax = cappedBySlots(maxAffordableOf(stock, priced, freePop), slotLimit);

  // Why the count is too much (for one unit while the field is empty): the same order of reasons as in
  // the Town Hall, in few words, because the line for it must not wrap. An empty row that only the other rows
  // leave nothing for just says "max 0". A full queue is said once above the list.
  const wanted = Math.max(count, 1);
  let reason: string | null = null;
  if (!queueFull && slotLimit !== undefined && wanted > slotLimit) {
    reason = t.paladin.freeSlots(slotLimit);
  } else if (!queueFull && wanted > aloneMax) {
    const affordable = whenAffordable(village, orderCost(priced, wanted), now);
    if (affordable.kind === 'warehouse') {
      reason = t.recruit.warehouseTooSmall;
    } else if (affordable.kind === 'never') {
      reason = t.recruit.notProduced;
    } else if (wanted * unit.pop > freePop) {
      reason = t.recruit.farmTooSmall;
    } else if (affordable.kind === 'later') {
      reason = t.townHall.enoughAt(formatUpcoming(affordable.atMs, now, language));
    }
  } else if (!queueFull && count > max) {
    reason = t.recruit.sharedByOthers;
  }
  const typed = count >= 1;

  return (
    <UnitRowItem className={styles.row} noble={noble} stock={stock}>
      {(infoButton, openPrice) => (
        <>
          <div className={styles.info}>
            <UnitHead unit={unit} atHome={village.unitsHome[unit.unit] ?? 0} total={total} info={infoButton} />
            {unit.unit === 'PALADIN' && <PaladinSlots />}
          </div>
          {/* the same place in every row, empty while no unit is home */}
          <div className={styles.dismissSlot}>
            <DismissUnit
              villageId={village.id}
              unit={unit}
              atHome={village.unitsHome[unit.unit] ?? 0}
              queueFull={dismissQueueFull}
            />
          </div>
          <div className={styles.controls}>
            <UnitCountInput
              value={count}
              onChange={onCount}
              max={max}
              limit={MAX_RECRUIT_COUNT}
              label={t.recruit.countLabel(t.units[unit.unit])}
              disabled={queueFull}
              onEnter={onEnter}
            />
          </div>
          <div className={styles.below}>
            <CostList
              className={typed ? `${styles.costs} ${styles.costsTotal}` : styles.costs}
              label={typed ? t.recruit.total(formatNumber(count, language)) : t.recruit.perUnit}
              timeLabel={t.recruit.time}
              cost={typed ? orderCost(priced, count) : unit.cost}
              pop={unit.pop * wanted}
              seconds={unit.secondsPerUnit * wanted}
              stock={stock}
              freePop={freePop}
              extra={
                // the raised noble price says so where it is shown; opens the price sheet
                noble !== undefined && noble.step > 0 && noble.factor > 1 ? (
                  <button
                    type="button"
                    className={styles.factorChip}
                    aria-haspopup="dialog"
                    aria-label={t.noble.factorChip(formatFactor(noble.factor, language))}
                    onClick={openPrice}
                  >
                    {t.noble.factor(formatFactor(noble.factor, language))}
                  </button>
                ) : undefined
              }
            />
            <p className={styles.reason}>{reason}</p>
          </div>
          {error !== null && (
            <div className={styles.rowError}>
              <ErrorMessage>{errorMessage(t, error)}</ErrorMessage>
            </div>
          )}
        </>
      )}
    </UnitRowItem>
  );
}

/**
 * The list item of a unit row: the noble's carries the info button with his price and rank,
 * like a building's row in the Town Hall; every other unit is a plain item.
 */
function UnitRowItem(props: {
  className: string | undefined;
  noble: Noble | undefined;
  stock?: ResourceAmounts;
  children: (infoButton: ReactNode, openPrice: () => void) => ReactNode;
}) {
  const { className, noble, stock, children } = props;
  const t = useT();
  if (noble === undefined) {
    return <li className={className}>{children(null, () => undefined)}</li>;
  }
  return (
    <InfoRow
      title={t.noble.title}
      label={t.noble.button}
      className={className}
      body={<NoblePriceBody noble={noble} stock={stock} />}
    >
      {children}
    </InfoRow>
  );
}

/** A unit whose requirements aren't met: what it costs and what it needs (current levels count). */
function LockedUnitRow(props: {
  villageId: number;
  unit: RecruitUnit;
  noble: Noble | undefined;
  atHome: number;
  total: number | undefined;
  dismissQueueFull: boolean;
}) {
  const { villageId, unit, noble, atHome, total, dismissQueueFull } = props;
  const t = useT();
  return (
    <UnitRowItem className={`${styles.row} ${styles.locked}`} noble={noble}>
      {(infoButton) => (
        <>
          <div className={styles.info}>
            <UnitHead unit={unit} atHome={atHome} total={total} info={infoButton} />
            {unit.unit === 'PALADIN' && <PaladinSlots />}
          </div>
          <div className={styles.dismissSlot}>
            <DismissUnit villageId={villageId} unit={unit} atHome={atHome} queueFull={dismissQueueFull} />
          </div>
          <div className={styles.below}>
            <CostList
              className={styles.costs}
              label={t.recruit.perUnit}
              timeLabel={t.recruit.time}
              cost={unit.cost}
              pop={unit.pop}
              seconds={unit.secondsPerUnit}
            />
          </div>
          <p className={styles.needs}>
            {t.townHall.needs(
              unit.missing
                .map((requirement) => t.townHall.requirement(t.buildings[requirement.building], requirement.level))
                .join(', '),
            )}
          </p>
        </>
      )}
    </UnitRowItem>
  );
}

/**
 * Icon, name and how many of them are at home, with the village's total once the troops are loaded;
 * the noble's info button at the end.
 */
function UnitHead(props: { unit: RecruitUnit; atHome: number; total: number | undefined; info?: ReactNode }) {
  const { unit, atHome, total, info } = props;
  const { t, language } = useI18n();
  return (
    <div className={styles.unitHead}>
      <span className={styles.icon}>
        <Icon name={unit.unit} />
      </span>
      <span className={styles.unitTitle}>
        <h3 className={styles.name}>{t.units[unit.unit]}</h3>
        {/* two unbreakable parts: a narrow row breaks the line only before the total */}
        <span className={styles.atHome}>
          <span>{t.recruit.atHome(formatNumber(atHome, language))}</span>
          {total !== undefined && (
            <>
              {' '}
              <span>{t.recruit.ofTotal(formatNumber(total, language))}</span>
            </>
          )}
        </span>
      </span>
      {info}
    </div>
  );
}
