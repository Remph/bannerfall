// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { worldSettingsKey } from '../../api/queries/admin';
import { worldQueryKey } from '../../api/queries/world';
import { pregameWorldSettings, world } from '../../testing/fixtures';
import { renderPage } from '../../testing/renderPage';
import { OpeningCard } from './OpeningCard';

function openCard(opensAt: string | null) {
  renderPage({
    path: '/admin',
    url: '/admin',
    element: <OpeningCard />,
    data: [
      [worldSettingsKey, { ...pregameWorldSettings, opensAt }],
      [worldQueryKey, world],
    ],
  });
}

const mainButtons = () =>
  screen
    .getAllByRole('button')
    .filter((button) => button.getAttribute('data-variant') === 'main')
    .map((button) => button.textContent);

describe('OpeningCard', () => {
  afterEach(cleanup);

  it('leads with opening the world now, and asks first', () => {
    openCard(null);
    expect(mainButtons()).toEqual(['Open the world now']);
    fireEvent.click(screen.getByRole('button', { name: 'Open the world now' }));
    expect(screen.getByRole('alertdialog', { name: 'Open the world now' })).toBeTruthy();
  });

  it('leads with the time once one stands in the field', () => {
    openCard(null);
    fireEvent.change(screen.getByLabelText(/^Opens/), { target: { value: '2026-12-24T18:00' } });
    expect(mainButtons()).toEqual(['Set the time']);
    fireEvent.change(screen.getByLabelText(/^Opens/), { target: { value: '' } });
    expect(mainButtons()).toEqual(['Open the world now']);
  });

  it('leads with the time when the world has one already', () => {
    openCard('2026-12-24T17:00:00Z');
    expect(mainButtons()).toEqual(['Set the time']);
  });
});
