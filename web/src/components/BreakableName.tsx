import { Fragment } from 'react';

/** A player's or village's name that may go on in the next line after an "_", not in the middle of a word. */
export function BreakableName({ children }: { children: string }) {
  return children.split(/(?<=_)/).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}
