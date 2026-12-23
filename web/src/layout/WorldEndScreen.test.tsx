// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { meQueryKey } from '../api/queries/auth';
import { victoryQueryKey, worldQueryKey, type Victory } from '../api/queries/world';
import { me, world } from '../testing/fixtures';
import { renderPage } from '../testing/renderPage';
import { WorldEndScreen } from './WorldEndScreen';

const CODE = 'BF1-7X53-HSSX-3QCG-T9TD-GN';

function openScreen(seedCode: string | null) {
  const victory: Victory = {
    mode: 'NONE',
    dominationPercent: 60,
    holdHours: 48,
    keepCount: 5,
    keepPercent: 60,
    keepsNeeded: 3,
    endsAt: null,
    phase: 'ENDED',
    allVillages: 0,
    sides: [],
    leader: null,
    leaderSince: null,
    winsAt: null,
    result: { endedAt: '2026-10-15T20:00:00Z', reason: 'END_DATE', winner: null, sides: [] },
    seedCode,
  };
  renderPage({
    path: '/',
    url: '/',
    element: <WorldEndScreen />,
    data: [
      [meQueryKey, me],
      [worldQueryKey, { ...world, phase: 'ENDED' }],
      [victoryQueryKey, victory],
    ],
  });
}

describe('WorldEndScreen: play this world again', () => {
  beforeEach(() => {
    localStorage.clear();
    // jsdom has no dialogs: an open one is all the screen needs
    HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
      this.open = true;
    };
    Element.prototype.scrollIntoView = () => {}; // nor scrolling
  });
  afterEach(cleanup);

  it('unfolds the seed code of the ended world', () => {
    openScreen(CODE);
    expect(screen.queryByLabelText(`Seed code: ${CODE}`)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Play this world again' }));
    expect(screen.getByLabelText(`Seed code: ${CODE}`).textContent).toBe(CODE);
  });

  it('says nothing about it in a world without a code', () => {
    openScreen(null);
    expect(screen.getByRole('button', { name: 'Look around' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Play this world again' })).toBeNull();
  });
});
