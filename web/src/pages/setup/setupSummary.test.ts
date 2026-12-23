import { describe, expect, it } from 'vitest';
import { en } from '../../i18n/en';
import { pregameWorldSettings } from '../../testing/fixtures';
import { setupFromSettings, type SetupForm } from './setupPresets';
import { notInSummary, setupSummary } from './setupSummary';

const stored = setupFromSettings(pregameWorldSettings);
const summary = (changes: Partial<SetupForm> = {}) => setupSummary({ ...stored, ...changes }, 'Custom', en, 'en');
const value = (label: string, changes: Partial<SetupForm> = {}) =>
  summary(changes).find((row) => row.label === label)?.value;

describe('the summary of the world setup', () => {
  it('tells about every setting, or says why it does not', () => {
    const rows = [
      ...summary({ guildsEnabled: true, startLevel: 'VILLAGE', victoryMode: 'DOMINATION' }),
      ...summary({ mode: 'BLITZ', victoryMode: 'KEEPS' }),
      ...summary({ mode: 'TURNS' }),
    ];
    const told = new Set([...rows.flatMap((row) => row.of), ...notInSummary]);
    expect(Object.keys(stored).filter((key) => !told.has(key as keyof SetupForm))).toEqual([]);
  });

  it('has no setting twice on the list and among the rows', () => {
    const shown = new Set(summary().flatMap((row) => row.of));
    expect(notInSummary.filter((key) => shown.has(key))).toEqual([]);
  });

  it('says that turn mode is off, and how the turns run when it is on', () => {
    expect(value('Turn mode')).toBe('off');
    expect(value('Turn mode', { mode: 'TURNS', turnPace: 'TABLE', turnMinutes: '4' })).toBe(
      'At a table, 4 minutes per turn',
    );
  });

  it('has the victory with its share and holding time, in turns for a world in turns', () => {
    const domination = { victoryMode: 'DOMINATION', dominationPercent: '60', victoryHoldHours: '48' } as const;
    expect(value('Share of all villages (%)', domination)).toBe('60');
    expect(value('Held for (hours)', domination)).toBe('48');
    expect(value('Held for (turns)', { ...domination, mode: 'TURNS' })).toBe('2');
    expect(value('Held for (hours)', { victoryMode: 'NONE' })).toBeUndefined();
  });

  it('has the rest of a Blitz only there', () => {
    const night = { restStartHour: '23', restEndHour: '8' };
    expect(value('Rests at night', { mode: 'BLITZ', ...night })).toBe('23:00–08:00');
    expect(value('Rests at night', { mode: 'BLITZ', restStartHour: '0', restEndHour: '0' })).toBe('off');
    expect(value('Rests at night', night)).toBeUndefined();
  });
});
