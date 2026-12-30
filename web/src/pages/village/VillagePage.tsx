import { useMemo, useState, type ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { errorMessage } from '../../api/errors';
import { useCurrentAccount } from '../../api/queries/auth';
import { useRecruitment, useRefreshWhenUnitsDone } from '../../api/queries/recruitment';
import { useTroops } from '../../api/queries/troops';
import { useVillage, type Village } from '../../api/queries/villages';
import { useWorld } from '../../api/queries/world';
import { BuildOrderLine, BuildOrderList } from '../../components/BuildOrderLine';
import { Banner } from '../../components/Banner';
import { Card } from '../../components/Card';
import { ErrorMessage } from '../../components/ErrorMessage';
import { FoldAway } from '../../components/FoldAway';
import { Icon } from '../../components/Icon';
import { RecruitOrderLine, RecruitOrderList } from '../../components/RecruitOrderLine';
import { SegmentedControl } from '../../components/SegmentedControl';
import { useFinishedOrders } from '../../components/useFinishedOrders';
import { Message } from '../../components/Message';
import { formatCoords, formatGameDateTime, formatNumber } from '../../game/format';
import { bannerHallAvailable } from '../../game/banners';
import { buildingTypes, type UnitType } from '../../game/gameData';
import { clockTime } from '../../game/serverTime';
import { useGameNow } from '../../game/useServerTime';
import { presentUnits, supportTotals } from '../../game/troops';
import { useI18n, useT } from '../../i18n';
import { parseVillageId } from '../../layout/currentVillage';
import { CHAT_COLUMN_QUERY, DESKTOP_QUERY, useMediaQuery } from '../../layout/useMediaQuery';
import { useWorldEnded } from '../../layout/worldEnd';
import { bannersPath } from '../banners/bannerPaths';
import { warehousePath } from '../warehouse/warehousePaths';
import { buildingTarget } from './buildingTarget';
import { COMPACT, WIDE } from './scene/layouts';
import { VillageScene } from './scene/VillageScene';
import { VillageError } from './VillageError';
import { TutorialCard } from './TutorialCard';
import { VillageName } from './VillageName';
import { loadVillageView, saveVillageView, type VillageView } from './villageView';
import styles from './VillagePage.module.css';

/** /v/:villageId – the village overview (05-frontend §3). */
export function VillagePage() {
  const villageId = parseVillageId(useParams().villageId);
  if (villageId === undefined) {
    return <Navigate to="/" replace />;
  }
  // `key`: another village gets a fresh component (e.g. an open rename form doesn't carry over).
  return <VillageOverview key={villageId} villageId={villageId} />;
}

function VillageOverview({ villageId }: { villageId: number }) {
  const { t, language } = useI18n();
  const village = useVillage(villageId);
  const desktop = useMediaQuery(DESKTOP_QUERY);
  // from 1600 px the Now column beside the page shows the build queue, the training and the attacks
  const nowColumn = useMediaQuery(CHAT_COLUMN_QUERY);

  if (village.isPending) {
    return <p>{t.common.loading}</p>;
  }
  if (village.isError) {
    return <VillageError title={t.nav.village} error={village.error} onRetry={() => void village.refetch()} />;
  }

  const data = village.data;
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <VillageName village={data} />
        <p className={styles.meta}>
          {formatCoords(data.x, data.y)} · {t.village.points(formatNumber(data.points, language))}
        </p>
        <ProtectionNotice />
        {!nowColumn && <IncomingAttacksNotice village={data} />}
      </header>
      <TutorialCard villageId={data.id} />
      {/* desktop: buildings over troops | training, queue and facts at the side; phones and
          tablets: one column in the order buildings, queue, facts, troops, training. Two trees
          rather than CSS order, so the reading and tab order is the order on the screen. */}
      {desktop ? (
        <div className={styles.columns}>
          <div className={styles.main}>
            <Buildings village={data} />
            <div className={styles.pair}>
              <TroopsAtHome village={data} />
              {nowColumn ? <UnitsDoneRefresh villageId={data.id} /> : <TrainingSummary villageId={data.id} />}
            </div>
          </div>
          <div className={styles.side}>
            {!nowColumn && <QueueSummary village={data} />}
            <VillageFacts village={data} />
          </div>
        </div>
      ) : (
        <div className={styles.columns}>
          <Buildings village={data} />
          <QueueSummary village={data} />
          <VillageFacts village={data} />
          <TroopsAtHome village={data} />
          <TrainingSummary villageId={data.id} />
        </div>
      )}
    </div>
  );
}

/**
 * The width from which the village picture is spread out sideways (tablets, desktop). Narrower, the
 * wide picture's plates would shrink to 11 px and less; the compact one is kept from growing taller than a
 * tablet's screen instead (VillagePage.module.css).
 */
const WIDE_PICTURE_QUERY = '(min-width: 840px)';

/**
 * All buildings, as the village picture (the default) or as the list; a switch in the
 * header picks one and is remembered on the device. Each building links to its own screen or its
 * place in the Town Hall (`buildingTarget`), in both views.
 */
function Buildings({ village }: { village: Village }) {
  const t = useT();
  const [view, setView] = useState<VillageView>(loadVillageView);
  const wide = useMediaQuery(WIDE_PICTURE_QUERY);
  // a world without banners and paladins has no use for the Banner Hall: left out unless one stands
  // there (it trains the paladin too)
  const world = useWorld().data;
  const bannersOn = world?.bannersEnabled ?? true;
  const hallOn = world === undefined ? true : bannerHallAvailable(world);
  const choose = (next: VillageView) => {
    setView(next);
    saveVillageView(next);
  };
  return (
    <Card
      title={t.village.buildingsTitle}
      action={
        <SegmentedControl
          label={t.village.viewLabel}
          options={[
            { value: 'picture', label: t.village.viewPicture },
            { value: 'list', label: t.village.viewList },
          ]}
          value={view}
          onChange={choose}
          compact
        />
      }
    >
      {view === 'picture' ? (
        <div className={wide ? styles.picture : `${styles.picture} ${styles.pictureCompact}`}>
          <VillageScene village={village} layout={wide ? WIDE : COMPACT} bannersOn={bannersOn} hallOn={hallOn} />
        </div>
      ) : (
        <BuildingList village={village} bannersOn={bannersOn} hallOn={hallOn} />
      )}
    </Card>
  );
}

/** The buildings as a list in the canonical order, with icon, name and level. */
function BuildingList({ village, bannersOn, hallOn }: { village: Village; bannersOn: boolean; hallOn: boolean }) {
  const t = useT();
  return (
    <ul className={styles.buildings}>
      {buildingTypes.map((type) => {
        const level = village.buildings[type] ?? 0;
        if (type === 'BANNER_HALL' && !hallOn && level === 0) {
          return null;
        }
        return (
          <li key={type} className={level === 0 ? `${styles.building} ${styles.notBuilt}` : styles.building}>
            <Link
              viewTransition
              className={styles.buildingLink}
              to={buildingTarget(village.id, type, level, bannersOn)}
            >
              <span className={styles.buildingIcon}>
                <Icon name={type} />
              </span>
              <span className={styles.buildingName}>{t.buildings[type]}</span>
              {level === 0 ? (
                <span className={styles.badgeEmpty}>{t.village.notBuilt}</span>
              ) : (
                <span className={styles.badge}>{t.village.level(level)}</span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** What is being built, with the countdown of the running order; the controls are in the Town Hall. */
function QueueSummary({ village }: { village: Village }) {
  const t = useT();
  const shown = useFinishedOrders(village.id, village.buildQueue);
  return (
    <Card title={t.buildQueue.title}>
      {shown.length === 0 ? (
        <p className={styles.empty}>{t.buildQueue.empty}</p>
      ) : (
        <BuildOrderList>
          {shown.map(({ order, finished, held, entering }) => (
            <BuildOrderLine
              key={order.id}
              order={order}
              finished={finished}
              // behind another order it can't run: that one is done and only waits for the server's word
              held={held || village.buildQueue.indexOf(order) > 0}
              entering={entering}
            />
          ))}
        </BuildOrderList>
      )}
      <p className={styles.cardFooter}>
        <Link viewTransition className={styles.link} to={`/v/${village.id}/hq`}>
          {t.buildQueue.toTownHall}
          <Icon name="chevronRight" />
        </Link>
      </p>
    </Card>
  );
}

function VillageFacts({ village }: { village: Village }) {
  const { t, language } = useI18n();
  const { used, capacity } = village.population;
  return (
    <Card title={t.village.infoTitle}>
      <dl className={styles.facts}>
        <div>
          <dt>{t.village.population}</dt>
          <dd>
            {formatNumber(used, language)} / {formatNumber(capacity, language)}
          </dd>
        </div>
        <div>
          <dt>{t.village.storage}</dt>
          <dd>
            <Link viewTransition className={styles.factLink} to={warehousePath(village.id)}>
              {formatNumber(village.storageCapacity, language)}
              <Icon name="chevronRight" />
            </Link>
          </dd>
        </div>
        <div>
          <dt>{t.village.hiding}</dt>
          <dd>{formatNumber(village.hidingCapacity, language)}</dd>
        </div>
        <div>
          <dt>{t.village.loyaltyLabel}</dt>
          <dd>{village.loyalty}</dd>
        </div>
        {village.banner != null && (
          <div>
            <dt>{t.village.banner}</dt>
            <dd>
              {/* only the owner gets this field from the server (02-game-rules §21.7) */}
              <Link
                viewTransition
                className={`${styles.link} ${styles.bannerFact}`}
                to={bannersPath(village.id)}
                title={t.banners.flyingTitle(
                  t.banners.types[village.banner.type],
                  village.banner.tier,
                  village.banner.effectiveTier,
                )}
              >
                <Banner
                  type={village.banner.type}
                  tier={village.banner.tier}
                  size={20}
                  dormant={village.banner.effectiveTier === 0}
                />
                {t.banners.types[village.banner.type]}
              </Link>
            </dd>
          </div>
        )}
      </dl>
    </Card>
  );
}

/** The units of a list as rows of the card: icon and name left, the count right. */
function UnitRows({ units }: { units: [UnitType, number][] }) {
  const { t, language } = useI18n();
  return (
    <dl className={styles.facts}>
      {units.map(([type, count]) => (
        <div key={type}>
          <dt className={styles.unit}>
            <span className={styles.unitIcon}>
              <Icon name={type} />
            </span>
            {t.units[type]}
          </dt>
          <dd>{formatNumber(count, language)}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The village's own troops at home and, below them as a separate total, the support of other
 * villages standing here: the rally point has them by village; this is only how many.
 */
export function TroopsAtHome({ village }: { village: Village }) {
  const t = useT();
  const troops = useTroops(village.id);
  const own = presentUnits(village.unitsHome);
  const support = presentUnits(supportTotals(troops.data?.supportsHere ?? []));
  return (
    <Card title={t.village.troopsTitle}>
      {/* not before the troops are loaded: the support may still turn up */}
      {own.length === 0 && support.length === 0 && !troops.isPending && (
        <p className={styles.empty}>{t.village.noTroops}</p>
      )}
      {own.length > 0 && <UnitRows units={own} />}
      {support.length > 0 && (
        <section className={own.length > 0 ? styles.supportGroup : undefined}>
          <h3 className={styles.supportTitle}>{t.village.supportTitle}</h3>
          <UnitRows units={support} />
        </section>
      )}
    </Card>
  );
}

/**
 * The running recruit order of each building, with countdowns; the queues and controls are on the
 * recruit screen. While this card is on screen, finished units show up at home by themselves.
 */
function TrainingSummary({ villageId }: { villageId: number }) {
  const t = useT();
  const recruitment = useRecruitment(villageId);
  useRefreshWhenUnitsDone(villageId, recruitment.data, recruitment.dataUpdatedAt, recruitment.errorUpdatedAt);
  // each building trains one order at a time: the first of its queue
  const running = useMemo(() => (recruitment.data ?? []).flatMap((info) => info.queue.slice(0, 1)), [recruitment.data]);
  const shown = useFinishedOrders(villageId, running);
  const waiting = (recruitment.data ?? []).reduce((sum, info) => sum + Math.max(0, info.queue.length - 1), 0);

  let content: ReactNode;
  if (recruitment.isPending) {
    content = <p className={styles.empty}>{t.common.loading}</p>;
  } else if (recruitment.isError) {
    content = (
      <div className={styles.cardBody}>
        <ErrorMessage>{errorMessage(t, recruitment.error)}</ErrorMessage>
      </div>
    );
  } else if (shown.length === 0) {
    content = <p className={styles.empty}>{t.training.empty}</p>;
  } else {
    content = (
      <>
        <RecruitOrderList>
          {shown.map(({ order, finished, held, entering }) => (
            <RecruitOrderLine key={order.id} order={order} finished={finished} held={held} entering={entering} />
          ))}
        </RecruitOrderList>
        {waiting > 0 && <p className={styles.waiting}>{t.training.waiting(waiting)}</p>}
      </>
    );
  }
  return (
    <Card title={t.training.title}>
      {content}
      <p className={styles.cardFooter}>
        <Link viewTransition className={styles.link} to={`/v/${villageId}/recruit`}>
          {t.training.toRecruit}
          <Icon name="chevronRight" />
        </Link>
      </p>
    </Card>
  );
}

/**
 * From 1600 px the training card is in the Now column, but the troops at home and the population on
 * this page still change with every finished unit: the card's refresh stays.
 */
function UnitsDoneRefresh({ villageId }: { villageId: number }) {
  const recruitment = useRecruitment(villageId);
  useRefreshWhenUnitsDone(villageId, recruitment.data, recruitment.dataUpdatedAt, recruitment.errorUpdatedAt);
  return null;
}

/**
 * Shown while attacks are on their way to the village (`incomingAttacks`, counted by the server):
 * how many, with a link to the rally point's incoming list.
 */
function IncomingAttacksNotice({ village }: { village: Village }) {
  const t = useT();
  // no attack lands in an ended world
  const ended = useWorldEnded();
  const notice =
    village.incomingAttacks === 0 || ended ? null : (
      <Message
        sign="troops"
        tone="war"
        className={styles.attacks}
        title={t.village.incomingAttacks(village.incomingAttacks)}
        text={
          <Link
            viewTransition
            className={styles.attacksLink}
            to={{ pathname: `/v/${village.id}/rally`, hash: 'incoming' }}
          >
            {t.village.toIncoming}
          </Link>
        }
      />
    );
  // keyed: another village's notice is simply not there
  return <FoldAway key={village.id}>{notice}</FoldAway>;
}

/** Shown while the player's beginner protection lasts; disappears on the second it ends. */
function ProtectionNotice() {
  const { t, language } = useI18n();
  const me = useCurrentAccount();
  const now = useGameNow();
  const until = Date.parse(me.protectedUntil);
  if (!(until > now)) {
    return null;
  }
  return (
    <Message
      sign="shield"
      small
      title={t.village.protection(formatGameDateTime(clockTime(until, now), language))}
      text={t.village.protectionHint}
    />
  );
}
