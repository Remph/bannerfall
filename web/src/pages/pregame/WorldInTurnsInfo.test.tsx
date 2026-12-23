// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { meQueryKey } from '../../api/queries/auth';
import { publicWorldQueryKey, worldQueryKey, type World } from '../../api/queries/world';
import { me, turnInfo, turnWorld, world } from '../../testing/fixtures';
import { renderPage } from '../../testing/renderPage';
import { PregameNotice } from './PregameNotice';
import { WorldInfo } from './WorldInfo';

/** The value beside a label. */
const fact = (label: string) => screen.queryByText(label, { selector: 'dt' })?.nextElementSibling?.textContent ?? null;

function info(shown: World) {
  renderPage({
    path: '/',
    url: '/',
    element: <WorldInfo />,
    data: [
      [worldQueryKey, shown],
      [meQueryKey, me],
    ],
  });
}

describe('what a world says about its turns', () => {
  afterEach(cleanup);

  it('in the settings: when a turn runs and after which one it ends', () => {
    info(turnWorld);
    expect(fact('Kind of world')).toContain('Turn mode');
    expect(fact('When a turn runs')).toBe('when everybody is ready, or after 4 minutes');
    expect(fact('World ends')).toBe('after turn 40');
    cleanup();
    info({ ...turnWorld, turn: { ...turnInfo, pace: 'DAILY', limit: null } });
    expect(fact('When a turn runs')).toBe('when everybody is ready, or at 12:00 and 20:00 German time');
    expect(fact('World ends')).not.toContain('turn');
  });

  it('nothing in any other world', () => {
    info(world);
    expect(fact('Kind of world')).not.toContain('Turn mode');
    expect(fact('When a turn runs')).toBeNull();
  });

  it('at the login, with the turn being planned once it is open', () => {
    const shown = {
      name: 'Friday table',
      opensAt: null,
      phase: 'OPEN',
      mode: 'TURNS',
      turn: 15,
      turnLimit: 40,
    };
    renderPage({ path: '/', url: '/', element: <PregameNotice />, data: [[publicWorldQueryKey, shown]] });
    expect(screen.getByText(/played in turns/)).toBeTruthy();
    expect(screen.getByText(/15 of 40/)).toBeTruthy();
  });
});
