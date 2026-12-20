import { beforeEach, describe, expect, it, vi } from 'vitest';
import { serializeDataFile } from '@dungeon-manager/host';
import {
  clearCompendiumIndexes,
  downloadCompendium,
  entriesOfTree,
  loadCompendium,
  parseCompendiumFile,
  searchCompendium,
  statblockToSheet,
} from './compendium';
import { drawSteelData } from './rules';
import steelCompendium from './index';
import warrior from './test/fixtures/goblin-warrior.json';
import spinecleaver from './test/fixtures/goblin-spinecleaver.json';
import monarch from './test/fixtures/goblin-monarch.json';
import assassin from './test/fixtures/goblin-assassin.json';

describe('statblockToSheet', () => {
  it('makes a Draw Steel creature from a horde stat block', () => {
    const sheet = statblockToSheet(warrior);
    expect(sheet).toMatchObject({ kind: 'creature', name: 'Goblin Warrior', system: 'drawsteel', speed: 6 });
    expect(sheet.hitPoints).toEqual({ current: 15, max: 15, temp: 0 });
    expect(sheet.attributes).toEqual({ might: -2, agility: 2, reason: 0, intuition: 0, presence: -1 });
    expect(drawSteelData(sheet)).toMatchObject({
      level: 1,
      organization: 'Horde',
      role: 'Harrier',
      keywords: 'Goblin, Humanoid',
      ev: 3,
      size: '1S',
      stability: 0,
      freeStrike: 1,
    });
    expect(sheet.features).toEqual([
      { name: 'Crafty', description: "The warrior doesn't provoke opportunity attacks by moving." },
    ]);
    expect(sheet.notes).toContain('Movement: Climb.');
  });

  it('maps an ability with a power roll to tiers and the characteristic that gives the bonus', () => {
    const [charge, bury] = drawSteelData(statblockToSheet(warrior)).abilities!;
    expect(charge).toMatchObject({
      name: 'Spear Charge',
      keywords: 'Charge, Melee, Strike, Weapon',
      action: 'Main action',
      distance: 'Melee 1',
      target: 'One creature or object',
      characteristics: ['agility'],
      tiers: ['3 damage', '4 damage', '5 damage'],
    });
    expect(charge.cost).toBeUndefined();
    expect(bury).toMatchObject({
      cost: 2,
      tiers: [
        '5 damage; M < 0 bleeding (save ends)',
        '6 damage; M < 1 bleeding (save ends)',
        '7 damage; M < 2 bleeding (save ends)',
      ],
    });
  });

  it('keeps the roll as text when no characteristic gives its bonus', () => {
    const odd = JSON.parse(JSON.stringify(warrior));
    odd.features[0].effects[0].roll = 'Power Roll + 7';
    const [ability] = drawSteelData(statblockToSheet(odd)).abilities!;
    expect(ability.tiers).toBeUndefined();
    expect(ability.characteristics).toBeUndefined();
    expect(ability.effect).toContain('Power Roll + 7');
    expect(ability.effect).toContain('3 damage');
  });

  it('reads minions: stamina per minion, the encounter value of the squad, the captain bonus', () => {
    const sheet = statblockToSheet(spinecleaver);
    expect(drawSteelData(sheet)).toMatchObject({ organization: 'Minion', role: 'Brute', ev: 3 });
    expect(sheet.hitPoints.max).toBe(5);
    expect(sheet.features?.find((f) => f.name === 'With Captain')?.description).toBe('+1 damage bonus to strikes');
  });

  it('reads leaders: villain actions, triggers, costs inside effects, abilities without a roll', () => {
    const data = drawSteelData(statblockToSheet(monarch));
    expect(data.organization).toBe('Leader');
    expect(data.role).toBeUndefined();
    const byName = Object.fromEntries(data.abilities!.map((a) => [a.name, a]));
    expect(byName['Get in Here!']).toMatchObject({
      cost: 1,
      action: 'Maneuver',
      effect: expect.stringContaining('goblin runners'),
    });
    expect(byName['Meat Shield'].effect).toMatch(/^\*\*Trigger:\*\* A creature targets the monarch/);
    // A villain action has no action type: the sheet shows which one it is.
    expect(byName['What Are You Waiting For?'].action).toBe('Villain Action 1');
    expect(byName['Kill!'].keywords).toBeUndefined();
    expect(byName['Handaxe'].tiers).toEqual(['7 damage', '10 damage', '13 damage']);
    expect(byName['Handaxe'].effect).toBe('One ally within 10 squares of the monarch can make a free strike.');
  });

  it('puts costs of extra effects in front of their text', () => {
    const data = drawSteelData(statblockToSheet(assassin));
    expect(data.abilities!.some((a) => a.cost === 3)).toBe(true);
  });

  it('applies the options: icons and the source note', () => {
    const plain = statblockToSheet(warrior);
    expect(plain.features![0].name).toBe('Crafty');
    const withIcons = statblockToSheet(warrior, { icons: true, sourceNote: false });
    expect(withIcons.features![0].name).toBe('⭐️ Crafty');
    expect(drawSteelData(withIcons).abilities![0].name).toBe('🗡 Spear Charge');
    expect(withIcons.notes).toBe('Movement: Climb.');
  });

  it('is saved like the sheets of the example campaign: nothing of D&D', () => {
    const saved = JSON.parse(serializeDataFile(statblockToSheet(warrior)));
    expect(saved.system).toBe('drawsteel');
    expect(saved.spellcasting).toBeUndefined();
    expect(saved.ext.drawsteel.abilities).toHaveLength(2);
  });
});

describe('parseCompendiumFile', () => {
  it('reads one stat block or a list, and skips what is not one', () => {
    expect(parseCompendiumFile('a.json', JSON.stringify(warrior))).toHaveLength(1);
    expect(parseCompendiumFile('a.json', JSON.stringify([warrior, monarch, { type: 'other' }]))).toHaveLength(2);
  });
  it('explains what it cannot read', () => {
    expect(() => parseCompendiumFile('a.md', '# Goblin')).toThrow(/Markdown/);
    expect(() => parseCompendiumFile('a.json', '{"name":"x"}')).toThrow(/no stat block/);
  });
});

describe('the list of files', () => {
  const tree = [
    { path: 'README.md', type: 'blob' },
    { path: 'Monsters/Goblins/Goblins.json', type: 'blob' },
    { path: 'Monsters/Goblins/Statblocks/Goblin Warrior.json', type: 'blob' },
    { path: 'Monsters/Goblins/Statblocks', type: 'tree' },
    { path: 'Monsters/Undead/Statblocks/Zombie.json', type: 'blob' },
    { path: 'Dynamic Terrain/Statblocks/Pit.json', type: 'blob' },
  ];
  it('takes the stat blocks below the folder, with their family', () => {
    expect(entriesOfTree(tree, 'Monsters', 'Statblocks')).toEqual([
      { path: 'Monsters/Goblins/Statblocks/Goblin Warrior.json', name: 'Goblin Warrior', family: 'Goblins' },
      { path: 'Monsters/Undead/Statblocks/Zombie.json', name: 'Zombie', family: 'Undead' },
    ]);
    expect(entriesOfTree(tree, 'Monsters', '')).toHaveLength(3);
    expect(entriesOfTree(null, 'Monsters', 'Statblocks')).toEqual([]);
  });
});

describe('searching and loading', () => {
  const tree = {
    tree: [
      { path: 'Monsters/Goblins/Statblocks/Goblin Warrior.json', type: 'blob' },
      { path: 'Monsters/Goblins/Statblocks/Goblin Monarch.json', type: 'blob' },
      { path: 'Monsters/Undead/Statblocks/Zombie.json', type: 'blob' },
    ],
  };
  const respond = (body: unknown, status = 200) =>
    Promise.resolve(new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));

  beforeEach(() => {
    clearCompendiumIndexes();
    localStorage.clear();
  });

  it('fetches the list once, searches names and families, and loads one creature from raw.githubusercontent.com', async () => {
    const fetcher = vi.fn((url: string) => (url.includes('api.github.com') ? respond(tree) : respond(warrior)));
    const hits = await searchCompendium('goblin', {}, undefined, fetcher);
    expect(hits.map((h) => h.name)).toEqual(['Goblin Monarch', 'Goblin Warrior'].sort());
    expect(await searchCompendium('undead', {}, undefined, fetcher)).toEqual([
      { key: 'Monsters/Undead/Statblocks/Zombie.json', name: 'Zombie', summary: 'Undead' },
    ]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toBe(
      'https://api.github.com/repos/SteelCompendium/data-bestiary-json/git/trees/main?recursive=1',
    );
    const sheet = await loadCompendium(
      hits.find((h) => h.name === 'Goblin Warrior')!,
      {},
      undefined,
      fetcher,
    );
    expect(sheet.name).toBe('Goblin Warrior');
    expect(fetcher.mock.calls[1][0]).toBe(
      'https://raw.githubusercontent.com/SteelCompendium/data-bestiary-json/main/Monsters/Goblins/Statblocks/Goblin%20Warrior.json',
    );
  });

  it('uses the repository, branch and folders of the options', async () => {
    const fetcher = vi.fn(() => respond({ tree: [{ path: 'bestiary/Orcs/blocks/Orc.json', type: 'blob' }] }));
    const hits = await searchCompendium(
      '',
      { repo: 'me/fork', branch: 'v2', folder: 'bestiary', statblocks: 'blocks' },
      undefined,
      fetcher,
    );
    expect(hits).toEqual([{ key: 'bestiary/Orcs/blocks/Orc.json', name: 'Orc', summary: 'Orcs' }]);
    expect(fetcher).toHaveBeenCalledWith('https://api.github.com/repos/me/fork/git/trees/v2?recursive=1', undefined);
  });

  it('explains rate limits, missing repositories and bad options, and tries again after a failure', async () => {
    await expect(searchCompendium('', {}, undefined, () => respond('', 403))).rejects.toThrow(/import files/);
    await expect(searchCompendium('', {}, undefined, () => respond('', 404))).rejects.toThrow(/404/);
    await expect(searchCompendium('', { repo: 'nope' }, undefined, () => respond(tree))).rejects.toThrow(
      /not a repository/,
    );
    await expect(searchCompendium('', {}, undefined, () => respond({ tree: [] }))).rejects.toThrow(/no stat blocks/);
    expect((await searchCompendium('', {}, undefined, () => respond(tree))).length).toBe(3);
  });

  it('downloads every stat block for the standard data, skipping files it cannot read', async () => {
    const fetcher = vi.fn((url: string) =>
      url.includes('api.github.com')
        ? respond(tree)
        : url.includes('Zombie')
          ? respond('', 404)
          : respond(url.includes('Monarch') ? monarch : warrior),
    );
    const progress = vi.fn();
    const sheets = await downloadCompendium({}, progress, undefined, fetcher);
    expect(sheets.map((s) => s.name)).toEqual([monarch.name, warrior.name].sort());
    expect(progress).toHaveBeenNthCalledWith(1, 0, 3);
    expect(progress).toHaveBeenLastCalledWith(3, 3);
    await expect(
      downloadCompendium({}, progress, undefined, (url: string) =>
        url.includes('api.github.com') ? respond(tree) : respond('', 500),
      ),
    ).rejects.toThrow(/none of the 3/);
  });

  it('offers the whole bestiary as the standard data of the source', () => {
    const source = steelCompendium.creatureSources?.[0];
    expect(source?.download?.from).toBe('github.com/SteelCompendium/data-bestiary-json');
  });
});

describe('the extension', () => {
  it('offers the Steel Compendium as a creature source with its parsing options', () => {
    const source = steelCompendium.creatureSources?.[0];
    expect(source?.id).toBe('steel-compendium');
    expect(source?.options?.map((o) => o.id)).toEqual([
      'repo',
      'branch',
      'folder',
      'statblocks',
      'icons',
      'sourceNote',
    ]);
    expect(source?.attribution).toContain('DRAW STEEL Creator License');
  });
});
