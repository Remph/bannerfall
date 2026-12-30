import { useSoloWorld } from '../../api/queries/world';
import { BackLink } from '../../components/BackLink';
import { Card } from '../../components/Card';
import { useI18n } from '../../i18n';
import { PageHead } from '../../components/PageHead';
import { useEffectiveTheme } from '../../theme/useEffectiveTheme';
import styles from './AboutPage.module.css';
// no-inline: the pictures stay files of their own, unchanged, with their title and creator
import logoForDark from './logo-for-dark.svg?no-inline';
import logoForLight from './remph-logo-for-light.svg?no-inline';

/** Where the medieval icons and the plain signs come from, and their licences. */
const GAME_ICONS_URL = 'https://game-icons.net';
const CC_BY_3_URL = 'https://creativecommons.org/licenses/by/3.0/';
const FEATHER_URL = 'https://feathericons.com';
const FEATHER_LICENCE_URL = 'https://github.com/feathericons/feather/blob/v4.29.2/LICENSE';

/**
 * /about – what Bannerfall is, who made it, the thanks to the test players and the credits for
 * fonts, graphics and software (05-frontend §3).
 */
export function AboutPage() {
  const { t } = useI18n();
  const about = t.about;
  const solo = useSoloWorld();
  const theme = useEffectiveTheme();
  return (
    <div className={styles.page}>
      <PageHead back={<BackLink to="/">{about.back}</BackLink>} title={about.title}>
        <p className={styles.intro}>{solo ? about.introSolo : about.intro}</p>
      </PageHead>
      <div className={styles.maker}>
        {/* no text of its own: the name stands beside it */}
        <img className={styles.makerLogo} src={theme === 'dark' ? logoForDark : logoForLight} alt="" />
        <p className={styles.makerText}>
          {about.madeBy} <strong className={styles.makerName}>{about.maker}</strong>
        </p>
      </div>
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
          <a href={FEATHER_URL} target="_blank" rel="noopener">
            {about.signsSource}
          </a>
          <a href={FEATHER_LICENCE_URL} target="_blank" rel="noopener">
            {about.signsLicence}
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
