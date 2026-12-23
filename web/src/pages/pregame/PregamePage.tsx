import { Link, Navigate } from 'react-router';
import { errorMessage } from '../../api/errors';
import { useAdminWorldSettings, useOpenWorldNow } from '../../api/queries/admin';
import { useCurrentAccount } from '../../api/queries/auth';
import { useSetupDone } from '../../api/queries/setup';
import { useWorld } from '../../api/queries/world';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ErrorMessage } from '../../components/ErrorMessage';
import { formatDateTime } from '../../game/format';
import { formatNightHours } from '../../game/nightBonus';
import { useI18n } from '../../i18n';
import { pendingSetupCode } from '../setup/setupCode';
import { OpeningCountdown } from './OpeningCountdown';
import { LoadError } from '../../components/LoadError';
import { Message } from '../../components/Message';
import { Note } from '../../components/Note';
import styles from './Pregame.module.css';
import { WorldInfo } from './WorldInfo';

/**
 * What a player sees instead of a village while the world has not opened: when it opens, a
 * countdown, how many have registered and the world settings. The chat is in the frame around it.
 */
export function PregamePage() {
  const { t, language } = useI18n();
  const me = useCurrentAccount();
  const world = useWorld();
  if (pendingSetupCode() !== null) {
    // back from the login or registration the setup link sent the host to
    return <Navigate to="/setup" replace />;
  }
  if (world.isError) {
    return <LoadError error={world.error} onRetry={() => void world.refetch()} />;
  }
  if (world.data === undefined) {
    return <p>{t.common.loading}</p>;
  }
  const { name, opensAt, endsAt, registeredPlayers, guildsEnabled, guildStartTogether, soloMode, mode, rest, turn } =
    world.data;
  // a solo world: the host opens it himself, and nobody else is
  // waiting for it, so the page speaks to him and offers the opening right here
  const soloHost = soloMode && me.role === 'ADMIN';
  return (
    <div className={styles.page}>
      {me.role === 'ADMIN' && <SetupOffer />}
      <section className={styles.hero} aria-labelledby="pregame-title">
        <h1 id="pregame-title" className={styles.title}>
          {t.pregame.title(name)}
        </h1>
        {opensAt === null || opensAt === undefined ? (
          soloHost ? (
            <SoloOpen />
          ) : (
            <p className={styles.opens}>{t.pregame.noTime}</p>
          )
        ) : (
          <>
            <p className={styles.opens}>{t.pregame.opensAt(formatDateTime(Date.parse(opensAt), language))}</p>
            <p className={styles.countdown}>
              <span className={styles.countdownLabel}>{t.pregame.countdown}</span>
              <OpeningCountdown opensAt={opensAt} />
            </p>
          </>
        )}
        {mode === 'BLITZ' && (
          <p className={styles.text}>
            {t.pregame.blitz(
              rest == null ? null : formatNightHours(rest),
              endsAt == null ? null : formatDateTime(Date.parse(endsAt), language),
            )}
          </p>
        )}
        {turn != null && <p className={styles.text}>{t.pregame.turns(turn.limit)}</p>}
        {!soloMode && <p className={styles.text}>{t.pregame.registered(registeredPlayers)}</p>}
        <p className={styles.text}>{soloHost ? t.pregame.explainerSolo : t.pregame.explainer}</p>
      </section>
      {me.role === 'ADMIN' && <AdminHint />}
      {guildsEnabled && (
        <Note
          sign="guild"
          more={
            <Link viewTransition to="/guild">
              {t.pregame.toGuilds}
            </Link>
          }
        >
          {soloMode
            ? t.pregame.guildsHintSolo
            : guildStartTogether
              ? t.pregame.guildsTogetherHint
              : t.pregame.guildsHint}
        </Note>
      )}
      <Card title={t.worldInfo.title}>
        <WorldInfo />
      </Card>
    </div>
  );
}

/** The solo host's opening: what happens, and the button that does it. */
function SoloOpen() {
  const { t } = useI18n();
  const settings = useAdminWorldSettings();
  const open = useOpenWorldNow();
  // while the setup isn't done, its card above is the one thing to do first
  if (settings.data?.setupDone !== true) {
    return <p className={styles.opens}>{t.pregame.noTime}</p>;
  }
  return (
    <>
      <p className={styles.opens}>{t.pregame.soloHost}</p>
      <div className={styles.soloOpen}>
        <Button disabled={open.isPending} onClick={() => open.mutate()}>
          {t.pregame.openNow}
        </Button>
      </div>
      {open.isError && <ErrorMessage>{errorMessage(t, open.error)}</ErrorMessage>}
    </>
  );
}

/** The guided world setup, offered to the host until he finishes or skips it. */
function SetupOffer() {
  const { t } = useI18n();
  const settings = useAdminWorldSettings();
  const done = useSetupDone();
  if (settings.data === undefined || settings.data.setupDone) {
    return null;
  }
  return (
    <section aria-labelledby="setup-entry-title">
      <Message
        sign="hammer"
        title={
          <h2 id="setup-entry-title" className={styles.setupTitle}>
            {t.setup.entry.title}
          </h2>
        }
        text={t.setup.entry.text}
      />
      <div className={styles.setupActions}>
        <Link viewTransition className={styles.setupStart} to="/setup">
          {t.setup.entry.start}
        </Link>
        <button type="button" className={styles.setupSkip} disabled={done.isPending} onClick={() => done.mutate(false)}>
          {t.setup.entry.skip}
        </button>
      </div>
      {done.isError && <ErrorMessage>{errorMessage(t, done.error)}</ErrorMessage>}
    </section>
  );
}

/** After the setup: where the host changes the settings now. */
function AdminHint() {
  const { t } = useI18n();
  const settings = useAdminWorldSettings();
  if (settings.data?.setupDone !== true) {
    return null;
  }
  return (
    <Note
      sign="settings"
      more={
        <Link viewTransition to="/admin?tab=world">
          {t.pregame.toAdmin}
        </Link>
      }
    >
      {t.pregame.adminHint}
    </Note>
  );
}
