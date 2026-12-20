import { describe, expect, it } from 'vitest';
import { abilityOf, clearLibraryIndex, entryOf, filesOfIndex, searchLibrary, stripLinks } from './librarySource';

describe('library source', () => {
  it('reads the entries of an index file', () => {
    const files = filesOfIndex(
      [
        '# Treasure Index',
        '',
        'Total: 2',
        '',
        '- [Black Ash Dart](../treasure/1st-echelon/consumable/black-ash-dart.md)',
        '- ["Ballad of the Beast"](../feature/ability/troubadour/level-1/ballad-of-the-beast.md)',
        '- [Brawny](../perk/brawny.md)',
      ].join('\n'),
    );
    expect(files).toEqual([
      {
        path: 'en/unified/json/treasure/1st-echelon/consumable/black-ash-dart.json',
        name: 'Black Ash Dart',
        summary: '1st-echelon · consumable',
      },
      {
        path: 'en/unified/json/feature/ability/troubadour/level-1/ballad-of-the-beast.json',
        name: 'Ballad of the Beast',
        summary: 'troubadour · level-1',
      },
      { path: 'en/unified/json/perk/brawny.json', name: 'Brawny', summary: 'perk' },
    ]);
  });

  it('searches the treasure index fetched from raw.githubusercontent.com', async () => {
    clearLibraryIndex();
    localStorage.clear();
    const urls: string[] = [];
    const fetcher = async (url: string) => {
      urls.push(url);
      return new Response(
        '- [Black Ash Dart](../treasure/1st-echelon/consumable/black-ash-dart.md)\n- [Battle Wings](../treasure/4th-echelon/trinket/battle-wings.md)',
      );
    };
    expect((await searchLibrary('items', 'wings', undefined, fetcher)).map((h) => h.name)).toEqual(['Battle Wings']);
    expect((await searchLibrary('items', '', undefined, fetcher)).length).toBe(2);
    expect(urls).toEqual([
      'https://raw.githubusercontent.com/SteelCompendium/data-unified/main/en/unified/md/_index/treasure.md',
    ]);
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

describe('abilities', () => {
  it('builds an ability of the abilities section', () => {
    const ability = abilityOf({
      name: 'Gasping in Pain',
      ability_type: 'Signature',
      usage: '[Main action](scc.v1:x/y)',
      distance: '[Melee](scc.v1:x) 1',
      target: 'One creature',
      keywords: ['[Melee](scc.v1:x)', 'Weapon'],
      effects: [
        { roll: 'Power Roll + [Agility](scc.v1:x)', tier1: '3 damage', tier2: '5 damage', tier3: '8 damage' },
        { name: 'Effect', effect: 'An ally gains 1 [surge](scc.v1:x).' },
      ],
    });
    expect(ability).toMatchObject({
      name: 'Gasping in Pain',
      action: 'Main action',
      distance: 'Melee 1',
      keywords: 'Melee, Weapon',
      characteristics: ['agility'],
      tiers: ['3 damage', '5 damage', '8 damage'],
      effect: '**Effect:** An ally gains 1 surge.',
    });
  });
});
