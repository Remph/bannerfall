// @vitest-environment jsdom
import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { myGuildQueryKey } from '../api/queries/guilds';
import { guildColor } from '../game/politicalMap';
import { renderPage } from '../testing/renderPage';
import { GuildFlag } from './GuildFlag';

function flag(guildId: number) {
  const { container } = renderPage({
    path: '/',
    url: '/',
    element: <GuildFlag guildId={guildId} />,
    data: [[myGuildQueryKey, { guild: { id: 1 }, role: 'MEMBER', invitations: [] }]],
  });
  return container.querySelector('svg')!;
}

describe('GuildFlag', () => {
  afterEach(cleanup);

  it('has the guild’s colour of the overview map, the own guild the green of friends', () => {
    expect(flag(4).querySelector('path')?.getAttribute('fill')).toBe(guildColor(4, 'light'));
    cleanup();
    expect(flag(1).querySelector('path')?.getAttribute('fill')).toBe('var(--map-mate)');
  });

  it('is decoration: the tag beside it says the same', () => {
    expect(flag(4).getAttribute('aria-hidden')).toBe('true');
  });
});
