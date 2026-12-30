import { describe, expect, it } from 'vitest';
import { byName } from './villageOrder';

describe('byName', () => {
  const names = (...list: string[]) => byName(list.map((name) => ({ name }))).map(({ name }) => name);

  it('sorts by name, with numbers by size and umlauts beside their letter', () => {
    expect(names('Zell', 'Örtel', 'Dorf 10', 'Dorf 2', 'Oslo', 'Aue')).toEqual([
      'Aue',
      'Dorf 2',
      'Dorf 10',
      'Örtel',
      'Oslo',
      'Zell',
    ]);
  });

  it('leaves the list it got as it was', () => {
    const list = [{ name: 'b' }, { name: 'a' }];
    byName(list);
    expect(list.map(({ name }) => name)).toEqual(['b', 'a']);
  });
});
