// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { villageQueryKey, type Village } from '../../api/queries/villages';
import { setTurnClock } from '../../game/serverTime';
import { showHours } from '../../game/turnTime';
import { en } from '../../i18n/en';
import { FIXTURE_NOW, village } from '../../testing/fixtures';
import { renderPage } from '../../testing/renderPage';
import { WarehousePage } from './WarehousePage';

function open(shown: Village = village, language: 'en' | 'de' = 'en') {
  return renderPage({
    path: '/v/:villageId/warehouse',
    url: `/v/${shown.id}/warehouse`,
    element: <WarehousePage />,
    data: [[villageQueryKey(shown.id), shown]],
    language,
  });
}

/** The warehouse page: stock and a countdown per resource, reached from the resource bar. */
describe('WarehousePage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FIXTURE_NOW));
  });

  afterEach(() => {
    cleanup();
    setTurnClock(null);
    showHours(false);
    en.resources.rateHours = 1;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('shows the capacity, the three resources and the way to the upgrade', () => {
    open();

    expect(screen.getByRole('heading', { level: 1, name: 'Warehouse' })).toBeTruthy();
    // the page frame of every village page: the village, its coordinates and the level
    expect(screen.getByText(/^Aldric's village \(61.*58\) · Lv 10$/)).toBeTruthy();
    expect(screen.getByText('Holds 6,397 of each resource')).toBeTruthy();
    const list = screen.getByRole('heading', { name: 'When is it full?' }).closest('section') as HTMLElement;
    const rows = within(list).getAllByRole('listitem');
    expect(rows.map((row) => within(row).getByText(/^(Wood|Clay|Iron)$/).textContent)).toEqual([
      'Wood',
      'Clay',
      'Iron',
    ]);
    expect(within(rows[0] as HTMLElement).getByText('4,200 / 6,397')).toBeTruthy();
    expect(within(rows[0] as HTMLElement).getByText(/^Full in /)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Upgrade the warehouse in the Town Hall' }).getAttribute('href')).toBe(
      `/v/${village.id}/hq#WAREHOUSE`,
    );
  });

  it('names the turn it is full in, not the hours, in a world in turns', () => {
    const nowMs = Date.parse(FIXTURE_NOW);
    setTurnClock({ number: 15, startMs: nowMs, nowMs });
    vi.spyOn(en.warehouse, 'fullAt').mockImplementation((when) => `Full ${when}`);
    open();
    expect(screen.queryByText(/^Full in \d+:/)).toBeNull();
    const full = screen.getAllByRole('button', { name: /^Full in turn \d+$/ });
    expect(full).toHaveLength(3);
    fireEvent.click(full[0]!);
    expect(full.map((time) => time.getAttribute('aria-pressed'))).toEqual(['true', 'true', 'true']);
  });

  it('tells the production for as many hours as its words say', () => {
    const hourly = { ...village, production: { ...village.production, wood: 804.5 } };
    open(hourly);
    expect(screen.getByText('804 per hour')).toBeTruthy();
    cleanup();
    en.resources.rateHours = 24;
    vi.spyOn(en.resources, 'rateLong').mockImplementation((amount) => `${amount} per turn`);
    open(hourly);
    expect(screen.getByText('19,308 per turn')).toBeTruthy();
  });

  it('says that a full resource loses its production and that nothing is produced without a rate', () => {
    open({
      ...village,
      resources: { ...village.resources, wood: 6397 },
      production: { wood: 33, clay: 0, iron: 33 },
    });

    expect(screen.getByText('Full: production is lost until you spend some')).toBeTruthy();
    expect(screen.getByText('Not produced')).toBeTruthy();
  });

  it('lists a running warehouse upgrade', () => {
    open({
      ...village,
      buildQueue: [
        {
          id: 1,
          building: 'WAREHOUSE',
          targetLevel: 11,
          startAt: '2026-10-15T20:00:00Z',
          endAt: '2026-10-15T21:00:00Z',
          demolish: false,
          automated: false,
        },
      ],
    });

    expect(screen.getByText('Lv 11')).toBeTruthy();
  });

  it('is shown in German too', () => {
    open(village, 'de');

    expect(screen.getByRole('heading', { level: 1, name: 'Speicher' })).toBeTruthy();
  });

  it('sends a village id that is not a number home', () => {
    renderPage({ path: '/v/:villageId/warehouse', url: '/v/x/warehouse', element: <WarehousePage />, data: [] });

    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
  });
});
