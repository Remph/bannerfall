// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { meQueryKey } from '../../api/queries/auth';
import { farmQueryKey } from '../../api/queries/farm';
import { farmTemplatesQueryKey } from '../../api/queries/farmTemplates';
import type { MapVillage } from '../../api/queries/map';
import { worldQueryKey } from '../../api/queries/world';
import { isFriendly, villageKind } from '../../game/mapView';
import { village as home, me, world } from '../../testing/fixtures';
import { renderPage } from '../../testing/renderPage';
import { VillagePanel } from './VillagePanel';

const GUILD = 3;

const base: MapVillage = {
  id: 90,
  x: 63,
  y: 57,
  name: 'Eichenau',
  playerId: 30,
  playerName: 'Hedwig',
  npc: false,
  points: 900,
  loyalty: null,
  loyaltySeenAt: null,
  guildId: null,
  guildTag: null,
  nextBannerRollAt: null,
  keep: false,
  note: null,
};

function panel(over: Partial<MapVillage>, enemy = false) {
  const village = { ...base, ...over };
  renderPage({
    path: '/',
    url: '/',
    element: (
      <VillagePanel
        village={village}
        kind={villageKind(village, me.playerId, GUILD)}
        friendly={isFriendly(village, me.playerId, GUILD)}
        ally={isFriendly(village, me.playerId, GUILD)}
        enemy={enemy}
        currentVillage={home}
        onClose={vi.fn()}
        onCover={vi.fn()}
      />
    ),
    data: [
      [meQueryKey, me],
      [worldQueryKey, { ...world, soloMode: false }],
      [farmQueryKey(home.id), []],
      [farmTemplatesQueryKey, [{ letter: 'A', units: { AXEMAN: 1 } }]],
    ],
  });
}

const farmLine = () => screen.queryByRole('region', { name: 'Raid with' });

/** The panel's farm buttons send an attack with one tap. */
describe('VillagePanel: the farm line', () => {
  beforeAll(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });

  afterEach(cleanup);

  it('is there for an enemy and a barbarian village', () => {
    panel({ guildId: 4, guildTag: 'FOE' });
    expect(farmLine()).toBeTruthy();
    cleanup();
    panel({ playerId: null, playerName: null, name: null });
    expect(farmLine()).toBeTruthy();
  });

  it('is not there for a guild mate or a lord in the own guild; the other actions stay', () => {
    for (const npc of [false, true]) {
      panel({ guildId: GUILD, guildTag: 'EWR', npc });
      expect(farmLine()).toBeNull();
      expect(screen.getByRole('link', { name: 'Support' })).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Attack' })).toBeTruthy();
      cleanup();
    }
  });
});

describe('VillagePanel: friend or enemy', () => {
  beforeAll(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });

  afterEach(cleanup);

  const links = () => screen.getAllByRole('link').map((link) => link.textContent);
  const sign = () => document.querySelector('[data-kind]')?.getAttribute('data-kind');

  it('leads with support for a friend and puts the attack last', () => {
    panel({ guildId: GUILD, guildTag: 'EWR', npc: true });
    const order = links().filter((name) => name !== 'Hedwig' && name !== '[EWR]');
    expect(order[0]).toBe('Support');
    expect(order[1]).toBe('Resources');
    expect(order.at(-1)).toBe('Attack');
    expect(sign()).toBe('mate');
  });

  it('leads with the attack for an enemy, under the red sign', () => {
    panel({ guildId: 4, guildTag: 'FOE', npc: true }, true);
    const order = links();
    expect(order.indexOf('Attack')).toBeLessThan(order.indexOf('Support'));
    expect(sign()).toBe('enemy');
  });

  it('keeps the owner’s sign for a lord who is neither', () => {
    panel({ npc: true });
    expect(sign()).toBe('npc');
  });
});
