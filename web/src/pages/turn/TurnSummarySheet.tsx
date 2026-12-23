import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ApiError } from '../../api/errors';
import { useCurrentAccount } from '../../api/queries/auth';
import { useTurnSummary, type TurnSummary } from '../../api/queries/turn';
import { useWorld } from '../../api/queries/world';
import { Button } from '../../components/Button';
import { Icon, type IconName } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { WindowButtons } from '../../components/WindowButtons';
import { UnitSummary } from '../../components/UnitSummary';
import { formatWhen } from '../../game/format';
import { reportDay } from '../../game/reports';
import { useGameNow } from '../../game/useServerTime';
import { useI18n } from '../../i18n';
import { notificationToast } from '../../realtime/notifications';
import { ActionsStayOn } from '../../layout/ActionsStayOn';
import { reportPath } from '../reports/reportPaths';
import { ReportLine } from '../reports/ReportLine';
import { LoadError } from '../../components/LoadError';
import styles from './TurnSummarySheet.module.css';
import { summaryFromSearch, withSummary, withoutSummary } from './turnPaths';

/** More battles than this are counted, with the way to the reports. */
const BATTLES_SHOWN = 6;

/** The end of a turn tells these in its own rows, or the strip does. */
const TOLD_ELSEWHERE: ReadonlySet<string> = new Set([
  'REPORT_CREATED',
  'BUILD_COMPLETE',
  'INCOMING_ATTACK',
  'TURN_WAITING',
]);

/**
 * What a turn brought the player (02-game-rules §35.4): the battles, what was finished at home, what is on its way
 * to them with the attacks first, and the rest of the news. `?summary=14` opens it on any page; after every turn it opens by
 * itself (`useSummaryOpens`).
 */
export function TurnSummarySheet({ missed }: { missed: { turn: number; more: number } | null }) {
  const { t } = useI18n();
  const world = useWorld().data;
  const [params, setParams] = useSearchParams();
  const asked = summaryFromSearch(params);
  const info = world?.turn ?? null;
  const shown = info === null ? undefined : asked;
  const over = info === null ? 0 : world?.phase === 'ENDED' ? info.number : info.number - 1;
  const summary = useTurnSummary(shown ?? null, true);
  // from turn to turn the sheet keeps what it shows, heading and all, until the next one is there: it
  // would shut to one line and open again
  const told = (shown !== undefined && summary.isPlaceholderData ? summary.data?.turn : undefined) ?? shown;
  const close = () => setParams(withoutSummary, { replace: true });
  return (
    <Sheet
      open={shown !== undefined}
      onClose={() => {
        // the dialog also reports a close that a link to another page caused
        if (shown !== undefined) {
          close();
        }
      }}
      title={told === over ? t.turn.summary.title(over) : t.turn.summary.titleEarlier(told ?? 0)}
    >
      {told !== undefined && (
        <Content
          turn={told}
          summary={summary}
          over={over}
          more={missed?.turn === told ? missed.more : 0}
          onClose={close}
        />
      )}
    </Sheet>
  );
}

function Content({
  turn,
  summary,
  over,
  more,
  onClose,
}: {
  turn: number;
  summary: ReturnType<typeof useTurnSummary>;
  over: number;
  more: number;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const labels = t.turn.summary;
  const ended = useWorld().data?.phase === 'ENDED';
  const [params] = useSearchParams();
  const none = summary.error instanceof ApiError && summary.error.code === 'TURN_SUMMARY_NOT_FOUND';
  return (
    <div className={styles.summary}>
      {more > 0 && <p className={styles.missed}>{labels.missed(more)}</p>}
      {summary.data !== undefined ? (
        <Parts summary={summary.data} />
      ) : none ? (
        <p className={styles.nothing}>{labels.none}</p>
      ) : summary.isError ? (
        <LoadError error={summary.error} onRetry={() => void summary.refetch()} />
      ) : (
        <p className={styles.nothing}>{t.common.loading}</p>
      )}
      <div className={styles.actions}>
        {/* closing changes nothing in the game, so it stays on while the world stands still */}
        <ActionsStayOn>
          <WindowButtons>
            <Button type="button" onClick={onClose}>
              {ended ? labels.close : labels.plan(over + 1)}
            </Button>
          </WindowButtons>
        </ActionsStayOn>
        {(turn > 1 || turn < over) && (
          <nav className={styles.browse} aria-label={labels.browse}>
            {turn > 1 ? (
              <Link replace to={{ search: withSummary(params, turn - 1) }}>
                <Icon name="chevronLeft" /> {labels.before(turn - 1)}
              </Link>
            ) : (
              <span />
            )}
            {turn < over && (
              <Link replace to={{ search: withSummary(params, turn + 1) }}>
                {labels.after(turn + 1)} <Icon name="chevronRight" />
              </Link>
            )}
          </nav>
        )}
      </div>
    </div>
  );
}

function Parts({ summary }: { summary: TurnSummary }) {
  const { t, language } = useI18n();
  const labels = t.turn.summary;
  const me = useCurrentAccount();
  const now = useGameNow();
  const several = me.villages.length > 1;
  const at = (village: { name: string | null }) => (several ? village.name : null);

  const battles = summary.reports.filter((report) => !isDelivery(report.kind));
  const deliveries = summary.reports.filter((report) => isDelivery(report.kind));
  // one line per village
  const trained = new Map<
    number,
    { village: TurnSummary['trained'][number]['village']; units: Record<string, number> }
  >();
  for (const { village, unit, count } of summary.trained) {
    const line = trained.get(village.id) ?? { village, units: {} };
    line.units[unit] = (line.units[unit] ?? 0) + count;
    trained.set(village.id, line);
  }
  const attacks = summary.coming.filter((each) => each.attacks > 0);
  const supports = summary.coming.filter((each) => each.supports > 0);
  const returns = summary.coming.filter((each) => each.returns > 0);
  const news = new Map(
    summary.events
      .filter((event) => !TOLD_ELSEWHERE.has(event.type))
      .flatMap((event) => {
        const toast = notificationToast(event, t, me, now, language);
        // a full warehouse is told once per village and hour of the game
        return toast === undefined ? [] : [[toast.text, toast] as const];
      }),
  );
  const home = summary.builds.length + trained.size + summary.research.length + deliveries.length;
  if (battles.length + home + summary.coming.length + news.size === 0) {
    return <p className={styles.nothing}>{labels.nothing}</p>;
  }
  const when = (first: string | null, count: number) =>
    first === null
      ? null
      : count === 1
        ? formatWhen(Date.parse(first), now, language)
        : labels.first(formatWhen(Date.parse(first), now, language));
  return (
    <>
      {battles.length > 0 && (
        <Part title={labels.battles}>
          {battles.slice(0, BATTLES_SHOWN).map((report) => (
            <ReportLine
              key={report.id}
              item={report}
              day={reportDay(Date.parse(report.happenedAt))}
              to={reportPath(report.id, 0, null)}
              open={false}
              pageTransition={false}
            />
          ))}
          {battles.length > BATTLES_SHOWN && (
            <Row icon="reports" to="/reports">
              {labels.moreReports(battles.length - BATTLES_SHOWN)}
            </Row>
          )}
        </Part>
      )}
      {home > 0 && (
        <Part title={labels.home}>
          {summary.builds.map(({ village, building, level, demolished }, index) => (
            <Row key={`build-${index}`} icon={building} note={[at(village)]}>
              {(demolished ? labels.demolished : labels.built)(t.buildings[building], level)}
            </Row>
          ))}
          {[...trained.values()].map(({ village, units }) => (
            <Row key={`trained-${village.id}`} icon="population" note={[at(village)]}>
              {labels.trained} <UnitSummary units={units} className={styles.units} />
            </Row>
          ))}
          {summary.research.map(({ unit, level }) => (
            <Row key={`research-${unit}-${level}`} icon={unit}>
              {labels.researched(t.units[unit], level)}
            </Row>
          ))}
          {deliveries.map((report) => (
            <ReportLine
              key={report.id}
              item={report}
              day={reportDay(Date.parse(report.happenedAt))}
              to={reportPath(report.id, 0, null)}
              open={false}
              pageTransition={false}
            />
          ))}
        </Part>
      )}
      {summary.coming.length > 0 && (
        <Part title={labels.coming}>
          {attacks.map(({ village, attacks: count, firstAttackAt }) => (
            <Row
              key={`attack-${village.id}`}
              icon="troops"
              war
              to={`/v/${village.id}/rally#incoming`}
              note={[village.name, when(firstAttackAt, count)]}
            >
              {labels.attacks(count)}
            </Row>
          ))}
          {supports.map(({ village, supports: count, firstSupportAt }) => (
            <Row
              key={`support-${village.id}`}
              icon="shield"
              to={`/v/${village.id}/rally#incoming`}
              note={[at(village), when(firstSupportAt, count)]}
            >
              {labels.supports(count)}
            </Row>
          ))}
          {returns.map(({ village, returns: count, firstReturnAt }) => (
            <Row
              key={`return-${village.id}`}
              icon="returning"
              to={`/v/${village.id}/rally#outgoing`}
              note={[at(village), when(firstReturnAt, count)]}
            >
              {labels.returns(count)}
            </Row>
          ))}
        </Part>
      )}
      {news.size > 0 && (
        <Part title={labels.news}>
          {[...news.values()].map((toast) => (
            <Row key={toast.text} icon="info" to={toast.to}>
              {toast.text}
            </Row>
          ))}
        </Part>
      )}
    </>
  );
}

/** Supports and resources that arrived or came home: no battle, so they stand under "At home". */
function isDelivery(kind: TurnSummary['reports'][number]['kind']): boolean {
  return kind === 'SUPPORT_ARRIVED' || kind === 'SUPPORT_RETURNED' || kind === 'TRADE_ARRIVED';
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className={styles.heading}>{title}</h3>
      <ul className={styles.rows}>{children}</ul>
    </section>
  );
}

function Row({
  icon,
  war = false,
  note = [],
  to,
  children,
}: {
  icon: IconName;
  /** An attack on the player: the one red row. */
  war?: boolean;
  /** Under the text: which village, when; what is null stays out. */
  note?: readonly (string | null)[];
  to?: React.ComponentProps<typeof Link>['to'];
  children: ReactNode;
}) {
  const under = note.filter((part) => part !== null).join(' · ');
  const content = (
    <>
      <Icon name={icon} className={styles.icon} />
      <span className={styles.text}>
        <span className={styles.what}>{children}</span>
        {under !== '' && <span className={styles.note}>{under}</span>}
      </span>
      {to !== undefined && <Icon name="chevronRight" className={styles.chevron} />}
    </>
  );
  return (
    <li className={war ? `${styles.row} ${styles.war}` : styles.row}>
      {to === undefined ? (
        <span className={styles.line}>{content}</span>
      ) : (
        <Link className={styles.line} to={to}>
          {content}
        </Link>
      )}
    </li>
  );
}
