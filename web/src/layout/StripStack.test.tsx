// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { Link } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import css from './StripStack.module.css?raw';
import { renderPage } from '../testing/renderPage';
import { StripStack } from './StripStack';

function Page({ start }: { start: number }) {
  const [count, setCount] = useState(start);
  return (
    <>
      <StripStack>
        {count > 0 && <aside>Paused</aside>}
        {count > 1 && <a href="/victory">Victory</a>}
        {count > 2 && <aside>New version</aside>}
      </StripStack>
      <Link to="/other">Away</Link>
      <input aria-label="Notices" value={count} onChange={(event) => setCount(Number(event.target.value))} />
    </>
  );
}

const open = (start: number, language: 'en' | 'de' = 'en') =>
  renderPage({ path: '/*', url: '/', element: <Page start={start} />, data: [], language });
const show = (count: number) =>
  fireEvent.change(screen.getByLabelText('Notices'), { target: { value: String(count) } });
const folded = () => screen.getByText('Paused').parentElement?.hasAttribute('data-folded');

describe('StripStack', () => {
  afterEach(cleanup);

  it('has no line under a single notice, or none', () => {
    open(0);
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    open(1);
    expect(screen.queryByRole('button')).toBeNull();
    expect(folded()).toBe(false);
  });

  it('says how many more wait, and unfolds and folds them', () => {
    open(3);
    const more = screen.getByRole('button', { name: '2 more notices' });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(folded()).toBe(true);

    fireEvent.click(more);
    expect(folded()).toBe(false);
    const fewer = screen.getByRole('button', { name: 'Fewer notices' });
    expect(fewer.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(fewer);
    expect(folded()).toBe(true);
  });

  it('follows the notices that come and go', async () => {
    open(1);
    show(2);
    expect(await screen.findByRole('button', { name: '1 more notice' })).toBeTruthy();
    show(1);
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
    expect(folded()).toBe(false);
  });

  it('is folded again on the next page', () => {
    open(3);
    fireEvent.click(screen.getByRole('button', { name: '2 more notices' }));
    fireEvent.click(screen.getByRole('link', { name: 'Away' }));
    expect(screen.getByRole('button', { name: '2 more notices' })).toBeTruthy();
    expect(folded()).toBe(true);
  });

  it('reads in German', () => {
    open(3, 'de');
    expect(screen.getByRole('button', { name: '2 weitere Meldungen' })).toBeTruthy();
  });

  it('folds on phones and tablets only: a desktop has the room and no line', () => {
    const phone = css.slice(css.indexOf('@media (max-width: 1023.98px)'));
    const everywhere = css.slice(0, css.indexOf('@media'));
    expect(phone).toMatch(/\[data-folded\][^{]*\{\s*display: none;/);
    expect(everywhere).toMatch(/\.more \{\s*display: none;/);
    expect(everywhere).not.toContain('data-folded');
  });
});
