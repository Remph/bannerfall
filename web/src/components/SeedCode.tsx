import { Fragment, useState } from 'react';
import { useT } from '../i18n';
import { Button } from './Button';
import { ErrorMessage } from './ErrorMessage';
import styles from './SeedCode.module.css';

/** A world's seed code to read and copy (02-game-rules §34). It wraps between its groups of four. */
export function SeedCode({ code }: { code: string }) {
  const t = useT();
  const [copied, setCopied] = useState<{ code: string; done: boolean } | null>(null);
  // the code changes with every saved setting: "Copied" must not stand beside one that wasn't
  const result = copied?.code === code ? copied : null;
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied({ code, done: true });
    } catch {
      setCopied({ code, done: false }); // no clipboard access: one tap selects the whole code
    }
  }
  return (
    <div className={styles.seedCode}>
      <code className={styles.code} aria-label={`${t.seedCode.label}: ${code}`}>
        {code.split('-').map((group, index) => (
          // two groups can be equal, and the list never changes its order
          <Fragment key={index}>
            {index > 0 && (
              <>
                -<wbr />
              </>
            )}
            {group}
          </Fragment>
        ))}
      </code>
      <div className={styles.action}>
        <Button type="button" variant="secondary" size="small" onClick={() => void copy()}>
          {t.seedCode.copy}
        </Button>
        {result?.done === true && <span role="status">{t.seedCode.copied}</span>}
      </div>
      {result?.done === false && <ErrorMessage>{t.seedCode.copyFailed}</ErrorMessage>}
    </div>
  );
}
