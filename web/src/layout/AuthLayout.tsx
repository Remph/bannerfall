import { Link, Outlet, useMatch } from 'react-router';
import { LanguageToggle } from '../components/LanguageToggle';
import { useT } from '../i18n';
import { PregameNotice } from '../pages/pregame/PregameNotice';
import styles from './AuthLayout.module.css';
import { Hills } from './Hills';

/** Frame for the login and register pages, and for guests on the privacy page (wider, for reading). */
export function AuthLayout() {
  const t = useT();
  const onPrivacy = useMatch('/privacy') !== null;
  return (
    <div className={styles.page}>
      {/* the same sky as in the game, higher, with the name of the game on it */}
      <header className={styles.sky}>
        <span className={styles.orb} aria-hidden="true" />
        <Hills className={styles.hills} />
        <div className={styles.tools}>
          <LanguageToggle />
        </div>
        <p className={styles.brand}>{t.common.appName}</p>
      </header>
      <main className={onPrivacy ? `${styles.main} ${styles.mainWide}` : styles.main}>
        <Outlet />
        <PregameNotice />
        {!onPrivacy && (
          <p className={styles.legal}>
            <Link viewTransition to="/privacy">
              {t.privacy.link}
            </Link>
          </p>
        )}
      </main>
    </div>
  );
}
