import { Link } from 'react-router';
import { useCurrentAccount } from '../../api/queries/auth';
import type { ReportItem, ReportSummary } from '../../api/queries/reports';
import { Banner } from '../../components/Banner';
import { Icon } from '../../components/Icon';
import { UnitSummary } from '../../components/UnitSummary';
import { formatDateTime, formatGameDateTime, formatNumber, formatTime } from '../../game/format';
import { reportDay, resultFor, viewerOf } from '../../game/reports';
import { resourceTypes } from '../../game/resources';
import { useTurnClock } from '../../game/useServerTime';
import { useHoursShown } from '../../game/useHoursShown';
import { useI18n } from '../../i18n';
import { reportIcon } from './reportIcon';
import styles from './ReportsPage.module.css';
import { reportTitle } from './reportText';

interface ReportLineProps {
  item: ReportItem;
  /** The day heading the line is under ("2026-10-16"): the line shows only the time if it happened that day. */
  day: string;
  /** The report, with the list (filter and page) the line is on: the detail's "back" link returns there. */
  to: string;
  /** The report is open next to the list (desktop). */
  open: boolean;
  /** Opening it is a page change that cross-fades (phones). */
  pageTransition: boolean;
  /** Select mode: the line is a checkbox instead of a link to the report. */
  selecting?: boolean;
  chosen?: boolean;
  onToggle?: () => void;
}

/**
 * One report: kind icon (coloured by the result, a gold ring for an attack with nobles),
 * title, time and result, the banners the reader gained there, who sent it (a copy); a
 * battle's loot and losses. It opens the report, or in select mode chooses it.
 */
export function ReportLine({
  item,
  day,
  to,
  open,
  pageTransition,
  selecting = false,
  chosen = false,
  onToggle,
}: ReportLineProps) {
  const { t, language } = useI18n();
  const me = useCurrentAccount();
  // a copy someone sent reads as its first owner saw it
  const title = reportTitle(t, item.kind, item.summary, viewerOf(item.sharedBy, me.playerId));
  const result = resultFor(item.kind, item.summary?.outcome ?? null);
  const bannersGained = item.summary?.bannersGained ?? [];
  const nobles = item.summary?.nobles ?? false;
  const happenedAt = Date.parse(item.happenedAt);
  const turn = useTurnClock();
  const hours = useHoursShown();
  const content = (
    <>
      <span className={[styles.kindIcon, styles[result], nobles && styles.noble].filter(Boolean).join(' ')}>
        <Icon name={reportIcon(item.kind, item.summary?.outcome ?? null)} />
      </span>
      <span className={styles.lineText}>
        <span className={styles.lineTitle}>
          {!item.read && <span className="sr-only">{t.reports.unread}: </span>}
          {title}
        </span>
        <span className={styles.lineMeta}>
          <span className="sr-only">
            {t.reports.kinds[item.kind]}
            {nobles && `, ${t.reports.withNobles}`} ·{' '}
          </span>
          {turn !== null
            ? (hours || reportDay(happenedAt) !== day) && formatGameDateTime(happenedAt, language)
            : reportDay(happenedAt) === day
              ? formatTime(happenedAt, language)
              : formatDateTime(happenedAt, language)}
          {result !== 'none' && (
            <span className={[styles.resultPill, styles[result]].filter(Boolean).join(' ')}>
              {t.reports.results[result]}
            </span>
          )}
          {bannersGained.length > 0 && (
            <span className={styles.bannerPill}>
              {bannersGained.map((banner, index) => (
                <Banner key={index} type={banner.type} tier={banner.tier} size={10} />
              ))}
              {t.reports.bannerGained(bannersGained.length)}
            </span>
          )}
          {item.sharedBy !== null && (
            <span className={styles.sharedPill}>
              <Icon name="send" /> {t.reports.sharedFrom(item.sharedBy.name)}
            </span>
          )}
        </span>
        {item.summary !== null && <BattleFacts kind={item.kind} summary={item.summary} />}
      </span>
    </>
  );
  return (
    <li
      className={[styles.line, !item.read && styles.unread, chosen && styles.chosen, open && styles.open]
        .filter(Boolean)
        .join(' ')}
    >
      {selecting ? (
        <label className={styles.lineLink}>
          <input type="checkbox" className={styles.check} checked={chosen} onChange={onToggle} aria-label={title} />
          {content}
        </label>
      ) : (
        <Link
          viewTransition={pageTransition}
          className={styles.lineLink}
          to={to}
          aria-current={open ? 'page' : undefined}
        >
          {content}
        </Link>
      )}
    </li>
  );
}

/**
 * A battle's third line: the resources taken (the attacker's with "full haul" when his
 * survivors carried all they could), then the reader's own losses or "no losses". Nothing for
 * other reports and for scouting without losses.
 */
function BattleFacts({ kind, summary }: { kind: ReportItem['kind']; summary: ReportSummary }) {
  const { t, language } = useI18n();
  const { loot, losses, fullHaul } = summary;
  const lost = Object.values(losses).some((count) => count > 0);
  const taken = loot !== null && resourceTypes.some((type) => loot[type] > 0);
  if (!taken && !lost && loot === null) {
    return null;
  }
  return (
    <span className={styles.lineFacts}>
      {taken && (
        <span className={styles.fact}>
          {kind === 'DEFENSE' && <span>{t.reports.lineTaken}</span>}
          {resourceTypes.map((type) => (
            <span key={type} className={styles.resource}>
              <Icon name={type} />
              <span className="sr-only">{t.resources[type]}: </span>
              {formatNumber(loot[type], language)}
            </span>
          ))}
          {fullHaul && <span className={styles.fullHaul}>{t.reports.fullHaul}</span>}
        </span>
      )}
      {lost ? (
        <span className={styles.fact}>
          {t.reports.lineLosses} <UnitSummary units={losses} className={styles.factUnits} />
        </span>
      ) : (
        <span className={styles.fact}>{t.reports.lineNoLosses}</span>
      )}
    </span>
  );
}
