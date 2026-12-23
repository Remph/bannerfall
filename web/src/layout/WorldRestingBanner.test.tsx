// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Button } from '../components/Button';
import { formatTime } from '../game/format';
import { renderPage } from '../testing/renderPage';
import { WorldEndContext, type WorldEnd } from './worldEnd';
import { WorldRestingBanner } from './WorldRestingBanner';

const until = '2026-11-07T07:00:00Z';
const morning = formatTime(Date.parse(until), 'en');

function open(world: WorldEnd) {
  renderPage({
    path: '/',
    url: '/',
    element: (
      <WorldEndContext value={world}>
        <WorldRestingBanner />
        <Button>Attack</Button>
      </WorldEndContext>
    ),
    data: [],
  });
}

describe('a Blitz at night', () => {
  afterEach(cleanup);

  it('says until when the world rests, and the game buttons are off for the same reason', () => {
    open({ ended: false, frozen: true, restsUntil: until });
    expect(screen.getByRole('complementary', { name: 'World at rest' }).textContent).toContain(
      `The world rests until ${morning}`,
    );
    const attack = screen.getByRole<HTMLButtonElement>('button', { name: 'Attack' });
    expect(attack.disabled).toBe(true);
    expect(attack.title).toBe(`The world rests until ${morning}`);
  });

  it('says nothing while the world runs', () => {
    open({ ended: false, frozen: false, restsUntil: null });
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Attack' }).disabled).toBe(false);
  });
});
