import styles from './Hills.module.css';

/**
 * The two bands of hills at the horizon: from "Background Elements Remastered" by Kenney, https://kenney.nl,
 * released under CC0. Changed: mirrored and pressed into flat bands, in the theme's colours. Credits in the About page.
 */
const FAR =
  'M65.5 19.5Q50 21 34.5 19.5 17.2 17.9 0 12.6L0 30 400 30 400 12.6Q369.8 3.9 302.3 11.5 255.4 16.8 227.3 12.6 223.9 12.1 220.7 11.4 150-2.7 100 12.6 82.8 17.9 65.5 19.5z';
const NEAR =
  'M0 14L0 30 400 30 400 14Q376.1 11.5 351.8 13.7 328.7 15.7 306.4 18.8 283.4 21.9 258.8 21.8 234.1 21.8 212.1 17.8 190.3 13.9 166.3 12.2 142.3 10.4 118.9 13 96.2 15.6 73.9 18.7 49.8 22 26.8 18.1 13.6 15.8 0 14z';

/** Decoration: stretched to the box `className` gives it. */
export function Hills({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 400 30" preserveAspectRatio="none" aria-hidden="true">
      <path className={styles.far} d={FAR} />
      <path className={styles.near} d={NEAR} />
    </svg>
  );
}
