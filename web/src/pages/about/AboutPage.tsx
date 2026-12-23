import { useSoloWorld } from '../../api/queries/world';
import { BackLink } from '../../components/BackLink';
import { Card } from '../../components/Card';
import { useI18n } from '../../i18n';
import { PageHead } from '../../components/PageHead';
import styles from './AboutPage.module.css';

/** Where the medieval icons come from, and their licence. */
const GAME_ICONS_URL = 'https://game-icons.net';
const CC_BY_3_URL = 'https://creativecommons.org/licenses/by/3.0/';

/**
 * /about – what Bannerfall is, the thanks to the test players and the credits for fonts,
 * graphics and software (05-frontend §3).
 */
export function AboutPage() {
  const { t } = useI18n();
  const about = t.about;
  const solo = useSoloWorld();
  return (
    <div className={styles.page}>
      <PageHead back={<BackLink to="/">{about.back}</BackLink>} title={about.title}>
        <p className={styles.intro}>{solo ? about.introSolo : about.intro}</p>
      </PageHead>
      <Card title={about.testersTitle}>
        <p className={styles.text}>{about.testers}</p>
        <p className={`${styles.text} ${styles.signature}`}>{about.testersSignature}</p>
      </Card>
      <Card title={about.originalTitle}>
        <p className={styles.text}>{about.original}</p>
      </Card>
      <Card title={about.graphicsTitle}>
        <p className={styles.text}>{about.graphics}</p>
        <p className={`${styles.text} ${styles.links}`}>
          <a href={GAME_ICONS_URL} target="_blank" rel="noopener">
            {about.graphicsSource}
          </a>
          <a href={CC_BY_3_URL} target="_blank" rel="noopener">
            {about.graphicsLicence}
          </a>
        </p>
      </Card>
      <Card title={about.fontsTitle}>
        <p className={styles.text}>{about.fonts}</p>
      </Card>
      <Card title={about.softwareTitle}>
        <p className={styles.text}>{about.software}</p>
      </Card>
    </div>
  );
}
