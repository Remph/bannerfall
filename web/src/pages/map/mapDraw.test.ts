import { describe, expect, it } from 'vitest';
import { villageColor, type MapColors } from './mapDraw';

const colors = {
  enemy: 'red',
  kinds: { own: 'gold', mate: 'green', player: 'blue', npc: 'violet', barbarian: 'grey' },
} as unknown as MapColors;

describe('villageColor', () => {
  it('is the owner’s colour, and red for an enemy whoever owns the village', () => {
    expect(villageColor('npc', false, false, colors)).toBe('violet');
    expect(villageColor('mate', false, true, colors)).toBe('green');
    expect(villageColor('npc', true, false, colors)).toBe('red');
    expect(villageColor('player', true, false, colors)).toBe('red');
  });

  it('is green for an allied lord, unless his village is marked as an enemy', () => {
    expect(villageColor('npc', false, true, colors)).toBe('green');
    expect(villageColor('npc', true, true, colors)).toBe('red');
  });
});
