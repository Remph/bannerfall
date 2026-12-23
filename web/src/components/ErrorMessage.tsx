import type { ReactNode } from 'react';
import { Note } from './Note';

/**
 * What went wrong; role="alert" makes screen readers announce it right away. The first sentence of the
 * message is its title. `more` is a way on (a link, a button).
 */
export function ErrorMessage({ children, more }: { children: string; more?: ReactNode }) {
  return (
    <Note sign="alert" tone="war" role="alert" more={more}>
      {children}
    </Note>
  );
}
