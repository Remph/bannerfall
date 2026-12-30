import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { Village } from '../api/queries/villages';
import { formatNumber } from '../game/format';
import { isFarmAlmostFull, isFull, projectResources, resourceTypes } from '../game/resources';
import { useGameNow } from '../game/useServerTime';
import { useI18n, useT } from '../i18n';
import { warehousePath } from '../pages/warehouse/warehousePaths';
import { useWorldEnded } from '../layout/worldEnd';
import { Icon } from './Icon';
import styles from './ResourceBar.module.css';
import { useCountedValue } from './useCountedValue';

/**
 * Wood, clay, iron and population of a village, ticking once per second (05-frontend §5). Each value
 * shows its maximum ("812/1,000": warehouse or farm). Phone: four compact columns, or with `compact`
 * only the amounts in one slim row (red when full, the farm amber when almost full). Desktop: always a row
 * with maximum, production and a fill bar per resource (`compact` is ignored there). Wood, clay and iron open
 * the warehouse page; population stays plain text, as the warehouse page doesn't cover the farm. A jump
 * (loot, a trade, a payment) counts to the new amount, a gain glowing gold for a moment.
 * Without `linked` they are plain text: the phone's slim row is one target that opens the details
 * (three 25 px links side by side were too small to hit).
 */
export function ResourceBar({
  village,
  compact = false,
  linked = true,
}: {
  village: Village;
  compact?: boolean;
  linked?: boolean;
}) {
  const { t, language } = useI18n();
  const now = useGameNow();
  const amounts = projectResources(village, now);
  const capacity = village.storageCapacity;
  const capacityShown = formatNumber(capacity, language);
  const { used, capacity: farm } = village.population;
  const farmAlmostFull = isFarmAlmostFull(used, farm);

  const ended = useWorldEnded();
  return (
    <ul className={compact ? `${styles.bar} ${styles.compact}` : styles.bar} aria-label={t.resources.title}>
      {resourceTypes.map((type) => {
        const amount = amounts[type];
        const full = isFull(amount, capacity);
        const rate = formatNumber(village.production[type] * t.resources.rateHours, language);
        return (
          // keyed by village too, so switching villages shows the other amounts at once
          <li key={`${village.id}-${type}`} className={full ? `${styles.item} ${styles.full}` : styles.item}>
            <StockCell linked={linked} villageId={village.id} title={t.resources.toWarehouse}>
              <Icon name={type} className={styles.icon} />
              <span className={styles.text}>
                <span className="sr-only">{t.resources[type]}: </span>
                <CountedAmount target={amount} perHour={village.production[type]} max={capacityShown} />
                <span className={styles.detail}>
                  {/* an ended world is frozen: nothing grows */}
                  <span aria-hidden="true">{ended ? t.worldEnd.paused : t.resources.rate(rate)}</span>
                  <span className="sr-only">, {ended ? t.worldEnd.paused : t.resources.rateLong(rate)}</span>
                  {full && <span className="sr-only">, {t.resources.full}</span>}
                </span>
                <Fill fraction={amount / capacity} />
              </span>
            </StockCell>
          </li>
        );
      })}
      <li
        className={[styles.item, styles.plain, used >= farm && styles.full, farmAlmostFull && styles.almostFull]
          .filter(Boolean)
          .join(' ')}
      >
        <Icon name="population" className={styles.icon} />
        <span className={styles.text}>
          <span className="sr-only">{t.resources.population}: </span>
          <Amount value={formatNumber(used, language)} max={formatNumber(farm, language)} />
          <span className={styles.detail} aria-hidden="true">
            {t.resources.population}
          </span>
          {used >= farm && <span className="sr-only">, {t.resources.populationFull}</span>}
          {farmAlmostFull && <span className="sr-only">, {t.resources.populationAlmostFull}</span>}
          <Fill fraction={used / farm} />
        </span>
      </li>
    </ul>
  );
}

/** A resource amount that counts to its new value after a jump (useCountedValue). */
function CountedAmount({ target, perHour, max }: { target: number; perHour: number; max: string }) {
  const { language } = useI18n();
  const { value, direction } = useCountedValue(target, perHour);
  const className = direction === 'up' ? styles.gain : direction === 'down' ? styles.spend : undefined;
  return <Amount value={formatNumber(value, language)} max={max} className={className} />;
}

/** "812/1,000": the value in bold, the maximum lighter; it wraps below on narrow screens. */
function Amount({ value, max, className }: { value: string; max: string; className?: string }) {
  const t = useT();
  return (
    <>
      <span className={className ? `${styles.amountLine} ${className}` : styles.amountLine}>
        <span className={styles.amount}>{value}</span>
        <span className={styles.max} aria-hidden="true">
          /{max}
        </span>
        <span className="sr-only"> ({t.resources.capacity(max)})</span>
      </span>
      {/* desktop: the room of the fullest store, so the stocks beside it stand still when a digit comes or goes */}
      <span className={styles.room} aria-hidden="true">
        <span className={styles.amount}>{max}</span>
        <span className={styles.max}>/{max}</span>
      </span>
    </>
  );
}

/** Thin bar under each value on desktop: how full the warehouse (or farm) is. */
function Fill({ fraction }: { fraction: number }) {
  const percent = Math.min(100, Math.max(0, fraction * 100));
  return (
    <span className={styles.fill} aria-hidden="true">
      <span style={{ width: `${percent}%` }} />
    </span>
  );
}

/** A stock's box: a link to the warehouse page, or the same box as plain text. */
function StockCell({
  linked,
  villageId,
  title,
  children,
}: {
  linked: boolean;
  villageId: number;
  title: string;
  children: ReactNode;
}) {
  if (!linked) {
    return <span className={styles.link}>{children}</span>;
  }
  return (
    <Link viewTransition className={styles.link} to={warehousePath(villageId)} title={title}>
      {children}
    </Link>
  );
}
