import { afterEach, describe, expect, it, vi } from 'vitest';
import { pregameWorldSettings as settings } from '../../testing/fixtures';
import {
  applyPreset,
  applySeedCode,
  endsInTheNight,
  instantToLocal,
  localToInstant,
  mapDiffers,
  newInviteCode,
  nextWeekend,
  noblesFromDays,
  playedHours,
  presetFacts,
  setupFromSettings,
  setupPresets,
  setupToRequest,
} from './setupPresets';

/** Wednesday noon */
const NOW = new Date(2026, 10, 4, 12).getTime();

describe('setup presets', () => {
  const base = setupFromSettings(settings);

  it('every preset gives a request the server takes', () => {
    for (const preset of setupPresets) {
      const request = setupToRequest(applyPreset(base, preset, NOW));
      expect(request, preset).not.toBeNull();
      // the pre-game values go along: they are fixed once the world opens
      expect(request?.mapSize, preset).not.toBeNull();
      expect(request?.npcLordCount, preset).not.toBeNull();
      expect(request?.victoryMode, preset).not.toBeNull();
    }
  });

  it('the solo preset replaces the default invite code with a fresh one, and keeps a chosen one', () => {
    const fresh = applyPreset({ ...base, inviteCode: 'change-me' }, 'solo', NOW);
    expect(fresh.inviteCode).toMatch(/^[a-z2-9]{10}$/);
    expect(fresh.inviteCode).not.toBe('change-me');
    expect(applyPreset({ ...base, inviteCode: '' }, 'solo', NOW).inviteCode).toMatch(/^[a-z2-9]{10}$/);
    expect(applyPreset({ ...base, inviteCode: 'our-secret' }, 'solo', NOW).inviteCode).toBe('our-secret');
    // the other presets leave the code alone
    expect(applyPreset({ ...base, inviteCode: 'change-me' }, 'friends', NOW).inviteCode).toBe('change-me');
  });

  it('custom keeps what is stored', () => {
    expect(applyPreset(base, 'custom', NOW)).toEqual(base);
  });

  it('the co-op preset brings many lords in lord guilds', () => {
    const form = applyPreset(base, 'coop', NOW);
    expect(Number(form.npcLordCount)).toBeGreaterThanOrEqual(20);
    expect(form.npcGuildsEnabled).toBe(true);
    expect(form.npcDifficulty).toBe('HARD');
    expect(presetFacts(base, 'coop').lords).toBe('20');
  });

  it('a preset’s map spread brings its map size and noble range', () => {
    expect(applyPreset(base, 'friends', NOW)).toMatchObject({
      mapSpread: 'NORMAL',
      mapSize: '100',
      nobleMaxDistance: '70',
    });
    expect(applyPreset(base, 'long', NOW)).toMatchObject({ mapSpread: 'WIDE', mapSize: '130', nobleMaxDistance: '91' });
    expect(setupToRequest(applyPreset(base, 'long', NOW))).toMatchObject({
      mapSpread: 'WIDE',
      mapSize: 130,
      nobleMaxDistance: 91,
    });
  });

  it('the solo preset makes a sleeping world for one player against lord guilds (2.1)', () => {
    const solo = applyPreset({ ...base, nightBonusEnabled: true }, 'solo', NOW);
    expect(solo).toMatchObject({
      soloMode: true,
      guildsEnabled: true,
      npcGuildsEnabled: true,
      nightBonusEnabled: false,
      npcDifficulty: 'NORMAL',
    });
    expect(setupToRequest(solo)).toMatchObject({ soloMode: true, nightBonusEnabled: false });
    // another preset after it is no solo world again; custom keeps what is stored
    expect(applyPreset(solo, 'friends', NOW).soloMode).toBe(false);
    expect(applyPreset(solo, 'coop', NOW).soloMode).toBe(false);
    expect(applyPreset(solo, 'custom', NOW).soloMode).toBe(true);
  });

  it('the Blitz preset is one weekend with nights, towns and its own pace', () => {
    const blitz = applyPreset(base, 'blitz', NOW);
    expect(setupToRequest(blitz)).toMatchObject({
      mode: 'BLITZ',
      restStartHour: 23,
      restEndHour: 8,
      startLevel: 'TOWN',
      speed: 48,
      unitSpeed: 0.4,
      mapSpread: 'CLOSE',
      mapSize: 80,
      nobleMaxDistance: 56,
      beginnerProtectionHours: 3,
      cancelWindowSeconds: 60,
      victoryHoldHours: 2,
      soloMode: false,
    });
    expect(blitz).toMatchObject({ opensAt: '2026-11-06T18:00', endsAt: '2026-11-08T22:00' });
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(playedHours(blitz, here)).toBe(34);
    expect(playedHours({ ...blitz, restEndHour: '23' }, here)).toBe(52);
    expect(playedHours({ ...blitz, opensAt: '' }, here)).toBeNull();
    expect(playedHours({ ...blitz, endsAt: '2026-11-06T17:00' }, here)).toBeNull();
    expect(endsInTheNight(blitz, here)).toBe(false);
    expect(endsInTheNight({ ...blitz, endsAt: '2026-11-08T23:00' }, here)).toBe(false);
    expect(endsInTheNight({ ...blitz, endsAt: '2026-11-08T23:30' }, here)).toBe(true);
    expect(endsInTheNight({ ...blitz, mode: 'STANDARD', endsAt: '2026-11-08T23:30' }, here)).toBe(false);
  });

  it('another preset after a stored Blitz takes its weekend and its queues back', () => {
    const stored = applyPreset(base, 'blitz', NOW);
    expect(applyPreset(stored, 'long', NOW)).toMatchObject({
      mode: 'STANDARD',
      startLevel: 'VILLAGE',
      cancelWindowSeconds: base.cancelWindowSeconds,
      buildQueueSize: base.buildQueueSize,
      buildQueueMax: base.buildQueueMax,
      tutorialEnabled: true,
      opensAt: '',
      endsAt: '',
    });
    expect(applyPreset(stored, 'custom', NOW)).toEqual(stored);
  });

  it('the turn mode preset is 40 turns from a town, timed at a table, without a date', () => {
    const dated = { ...base, endsAt: '2026-11-08T22:00' };
    const turns = applyPreset(dated, 'turns', NOW);
    expect(turns.endsAt).toBe('');
    expect(setupToRequest(turns)).toMatchObject({
      mode: 'TURNS',
      turnPace: 'TABLE',
      turnMinutes: 4,
      turnHours: [12, 20],
      turnLimit: 40,
      startLevel: 'TOWN',
      speed: 2,
      mapSpread: 'CLOSE',
      barbarianInitialCount: 20,
      npcLordCount: 6,
      buildQueueSize: 20,
      buildQueueMax: 30,
      beginnerProtectionHours: 120,
      dominationPercent: 60,
      victoryHoldHours: 48,
      nightBonusEnabled: false,
      barbarianWallsEnabled: false,
      tutorialEnabled: false,
      soloMode: false,
    });
    expect(presetFacts(base, 'friends').turns).toBeNull();
    expect(presetFacts(base, 'turns').turns).toBe('40');
  });

  it('another preset after a stored turn mode takes its town and its queues back', () => {
    const stored = applyPreset(base, 'turns', NOW);
    expect(applyPreset(stored, 'friends', NOW)).toMatchObject({
      mode: 'STANDARD',
      startLevel: 'VILLAGE',
      buildQueueSize: base.buildQueueSize,
      buildQueueMax: base.buildQueueMax,
      tutorialEnabled: true,
      nightBonusEnabled: true,
    });
    expect(applyPreset(stored, 'blitz', NOW)).toMatchObject({ mode: 'BLITZ', endsAt: '2026-11-08T22:00' });
    expect(applyPreset(stored, 'custom', NOW)).toEqual(stored);
  });

  it('every starting point after another one is the same as on a fresh world', () => {
    const points = setupPresets.filter((preset) => preset !== 'custom');
    const fresh = { ...base, inviteCode: 'our-secret' };
    for (const first of points) {
      for (const second of points) {
        const stored = applyPreset(fresh, first, NOW);
        expect(applyPreset(stored, second, NOW), `${second} after ${first}`).toEqual(applyPreset(fresh, second, NOW));
      }
    }
  });

  it('every starting point sets all that a stored world may have changed about it', () => {
    const stored: typeof base = {
      ...applyPreset(applyPreset(base, 'coop', NOW), 'turns', NOW),
      npcBannersEnabled: true,
      npcGuildMaxMembers: '20',
      guildMaxMembers: '2',
      barbarianWallsEnabled: true,
      turnPace: 'DAILY',
      turnMinutes: '9',
      turnHours: '7',
      turnLimit: '99',
      restStartHour: '1',
      restEndHour: '2',
    };
    const long = applyPreset(stored, 'long', NOW);
    expect(long).toMatchObject({
      npcBannersEnabled: false,
      npcGuildMaxMembers: '3',
      guildMaxMembers: '10',
      barbarianWallsEnabled: false,
      turnPace: 'TABLE',
      restStartHour: '23',
    });
    expect(applyPreset(stored, 'turns', NOW)).toEqual(applyPreset(base, 'turns', NOW));
  });

  it('the coming weekend starts today on a Friday afternoon and in a week on a Friday night', () => {
    const friday = (hour: number) => new Date(2026, 10, 6, hour).getTime();
    expect(nextWeekend(friday(17)).opensAt).toBe('2026-11-06T18:00');
    expect(nextWeekend(friday(18)).opensAt).toBe('2026-11-13T18:00');
    expect(nextWeekend(new Date(2026, 10, 7, 9).getTime()).opensAt).toBe('2026-11-13T18:00');
  });

  it('the rounds with friends let guild mates start together', () => {
    const stored = { ...base, guildStartTogether: false };
    expect(applyPreset(stored, 'friends', NOW).guildStartTogether).toBe(true);
    expect(applyPreset(stored, 'coop', NOW).guildStartTogether).toBe(true);
    expect(applyPreset(stored, 'custom', NOW).guildStartTogether).toBe(false);
  });

  it('the 1.6 rules are saved with the rest', () => {
    const request = setupToRequest({
      ...base,
      archersEnabled: true,
      moraleEnabled: true,
      moraleFloor: '50',
      noblePriceStep: '0',
      guildStartTogether: false,
    });
    expect(request).toMatchObject({
      archersEnabled: true,
      moraleEnabled: true,
      moraleFloor: 50,
      noblePriceStep: 0,
      guildStartTogether: false,
    });
    expect(setupToRequest({ ...base, moraleFloor: '20' })).toBeNull();
  });

  it('a value out of range stops the save', () => {
    expect(setupToRequest({ ...base, mapSize: '10' })).toBeNull();
    expect(setupToRequest({ ...base, dominationPercent: '5' })).toBeNull();
    expect(setupToRequest({ ...base, keepCount: '1.5' })).toBeNull();
  });

  it('the walls and victory settings are saved with the rest', () => {
    const request = setupToRequest({ ...base, barbarianWallsEnabled: true, victoryMode: 'KEEPS', keepCount: '6' });
    expect(request).toMatchObject({ barbarianWallsEnabled: true, victoryMode: 'KEEPS', keepCount: 6 });
  });
});

describe('pace hint', () => {
  it('scales the simulation: day 12 to 15 at speed 3, day 6 to 8 at speed 6', () => {
    expect(noblesFromDays('3')).toEqual([12, 15]);
    expect(noblesFromDays('6')).toEqual([6, 8]);
  });

  it('says nothing for an empty or bad speed', () => {
    expect(noblesFromDays('')).toBeNull();
    expect(noblesFromDays('0')).toBeNull();
  });
});

describe('times and codes', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('a datetime-local value goes there and back', () => {
    const instant = localToInstant('2026-11-07T18:00');
    expect(instant).not.toBeNull();
    expect(instantToLocal(instant)).toBe('2026-11-07T18:00');
    expect(localToInstant('')).toBeNull();
    expect(instantToLocal(null)).toBe('');
  });

  it('an invite code has ten letters and digits without look-alikes', () => {
    const code = newInviteCode();
    expect(code).toMatch(/^[a-hj-km-np-z2-9]{10}$/);
  });
});

describe('a seed code in the wizard', () => {
  const base = setupFromSettings(settings);
  const preview = (patch: Partial<typeof settings>, blitzMinutes = 0) => ({
    code: 'BF1-X',
    sameMap: true,
    blitzMinutes,
    settings: { ...settings, ...patch },
  });

  it('gives a Blitz the coming weekend, at the length the code knows', () => {
    const plain = applySeedCode(base, preview({ mode: 'BLITZ' }), NOW);
    expect([plain.opensAt, plain.endsAt]).toEqual(['2026-11-06T18:00', '2026-11-08T22:00']);
    // 36 hours: the end stays on Sunday evening, outside the night
    const short = applySeedCode(base, preview({ mode: 'BLITZ' }, 36 * 60), NOW);
    expect([short.opensAt, short.endsAt]).toEqual(['2026-11-07T10:00', '2026-11-08T22:00']);
    // longer than the days left: the weekend after it
    const long = applySeedCode(base, preview({ mode: 'BLITZ' }, 6 * 24 * 60), NOW);
    expect([long.opensAt, long.endsAt]).toEqual(['2026-11-09T22:00', '2026-11-15T22:00']);
  });

  it('takes the weekend of a stored Blitz away from any other round, and keeps other dates', () => {
    const dates = { opensAt: '2026-11-06T18:00', endsAt: '2026-11-08T22:00' };
    expect(applySeedCode({ ...base, ...dates, mode: 'BLITZ' }, preview({}), NOW)).toMatchObject({
      opensAt: '',
      endsAt: '',
    });
    expect(applySeedCode({ ...base, ...dates }, preview({}), NOW)).toMatchObject(dates);
  });

  it('takes the turns from the code, and no end date with them', () => {
    const turns: Partial<typeof settings> = {
      mode: 'TURNS',
      turnPace: 'DAILY',
      turnMinutes: 7,
      turnHours: [8, 20],
      turnLimit: 25,
    };
    const form = applySeedCode({ ...base, endsAt: '2026-11-08T22:00' }, preview(turns), NOW);
    expect(form.endsAt).toBe('');
    expect(setupToRequest(form, 'BF1-X')).toMatchObject({ ...turns, seedCode: 'BF1-X' });
  });

  it('gives a solo world an invite code of its own', () => {
    const solo = applySeedCode(base, preview({ soloMode: true, inviteCode: 'change-me' }), NOW);
    expect(solo.inviteCode).toMatch(/^[a-z2-9]{10}$/);
  });

  it('keeps the settings of a code, whatever was stored before it', () => {
    const code = preview({ npcGuildMaxMembers: 7, guildMaxMembers: 3, npcBannersEnabled: true, turnLimit: 25 });
    const form = applySeedCode(base, code, NOW);
    expect(form).toMatchObject({ npcGuildMaxMembers: '7', guildMaxMembers: '3', npcBannersEnabled: true });
    for (const preset of setupPresets) {
      expect(applySeedCode({ ...applyPreset(base, preset, NOW), opensAt: '', endsAt: '' }, code, NOW)).toEqual({
        ...form,
        opensAt: '',
        endsAt: '',
      });
    }
    expect(applyPreset(form, 'custom', NOW)).toEqual(form);
  });

  it('knows which changes make another map', () => {
    const form = applySeedCode(base, preview({ victoryMode: 'DOMINATION' }), NOW);
    expect(mapDiffers(form, { ...form, speed: '9', npcDifficulty: 'HARD', keepCount: '9', mapSize: '100.0' })).toBe(
      false,
    );
    for (const change of [
      { mapSize: '90' },
      { mapSpread: 'VAST' as const },
      { barbarianInitialCount: '1' },
      { barbariansPerNewPlayer: '9' },
      { npcLordCount: '9' },
      { barbarianWallsEnabled: !form.barbarianWallsEnabled },
      { victoryMode: 'KEEPS' as const },
    ]) {
      expect(mapDiffers(form, { ...form, ...change }), JSON.stringify(change)).toBe(true);
    }
  });
});
