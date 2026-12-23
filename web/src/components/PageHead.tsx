import type { ReactNode } from 'react';
import styles from './PageHead.module.css';

interface PageHeadProps {
  /** The `BackLink` of a page below another one. */
  back?: ReactNode;
  title: ReactNode;
  /** What stands right under the title: the village, a date, one line about the page. */
  children?: ReactNode;
}

/** The top of a page: the way back, its title, and a line or two about it, always at the same distances. */
export function PageHead({ back, title, children }: PageHeadProps) {
  return (
    <div className={styles.head}>
      {back}
      <h1 className={styles.title}>{title}</h1>
      {children}
    </div>
  );
}
