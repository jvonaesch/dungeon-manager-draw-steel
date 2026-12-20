import { describe, expect, it } from 'vitest';
import { entryOf, filesOfTree, stripLinks } from './librarySource';

describe('library source', () => {
  it('lists features, perks and treasures from a tree', () => {
    const files = filesOfTree([
      { type: 'blob', path: 'en/unified/json/feature/trait/devil/barbed-tail.json' },
      { type: 'blob', path: 'en/unified/json/perk/brawny.json' },
      { type: 'blob', path: 'en/unified/json/treasure/1st-echelon/consumable/black-ash-dart.json' },
      { type: 'blob', path: 'en/unified/json/monster/x.json' },
    ]);
    expect(files.features.map((f) => f.name)).toEqual(['Barbed Tail', 'Brawny']);
    expect(files.items[0]).toMatchObject({ name: 'Black Ash Dart', summary: '1st-echelon · consumable' });
  });

  it('strips cross references', () => {
    expect(stripLinks('a [melee](scc.v1:x/y) [strike](scc.v1:z) b')).toBe('a melee strike b');
  });

  it('builds a feature and an item', () => {
    expect(
      entryOf('features', { name: 'Barbed Tail', cost: '1 Point', effects: [{ effect: 'Hit [x](scc.v1:a).' }] }),
    ).toEqual({ name: 'Barbed Tail', description: '**Cost:** 1 Point\n\nHit x.', source: 'Steel Compendium' });
    expect(
      entryOf('items', {
        name: 'Dart',
        content: 'Text',
        echelon: '1',
        treasure_type: 'consumable',
        keywords: ['Magic'],
      }),
    ).toMatchObject({ name: 'Dart', notes: 'Text', rarity: 'Echelon 1', tags: ['consumable', 'Magic'] });
  });
});
