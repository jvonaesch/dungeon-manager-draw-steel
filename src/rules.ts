import { type DiceResult, type StatSheet } from '@dungeon-manager/host';

/**
 * Draw Steel rules the sheet needs: characteristics, skills, power roll tiers, stamina states, recoveries and the
 * respite. Draw Steel data that has no core field lives in `ext.drawsteel` (see `DrawSteelData`).
 * See docs/concepts/Draw Steel.md
 */
export const DRAW_STEEL = 'drawsteel';

export const CHARACTERISTICS = [
  { id: 'might', name: 'Might', abbr: 'MGT' },
  { id: 'agility', name: 'Agility', abbr: 'AGL' },
  { id: 'reason', name: 'Reason', abbr: 'REA' },
  { id: 'intuition', name: 'Intuition', abbr: 'INU' },
  { id: 'presence', name: 'Presence', abbr: 'PRE' },
] as const;

export const DRAW_STEEL_CONDITIONS = [
  'Bleeding',
  'Dazed',
  'Frightened',
  'Grabbed',
  'Prone',
  'Restrained',
  'Slowed',
  'Taunted',
  'Weakened',
];

/** The skills, by skill group, in the order of the hero sheet. */
export const SKILL_GROUPS: { group: string; skills: string[] }[] = [
  {
    group: 'Crafting',
    skills: ['Alchemy', 'Architecture', 'Blacksmithing', 'Fletching', 'Forgery', 'Jewelry', 'Mechanics', 'Tailoring'],
  },
  {
    group: 'Exploration',
    skills: ['Climb', 'Drive', 'Endurance', 'Gymnastics', 'Heal', 'Jump', 'Lift', 'Navigate', 'Ride', 'Swim'],
  },
  {
    group: 'Interpersonal',
    skills: [
      'Brag',
      'Empathize',
      'Flirt',
      'Gamble',
      'Handle Animals',
      'Interrogate',
      'Intimidate',
      'Lead',
      'Lie',
      'Music',
      'Perform',
      'Persuade',
      'Read Person',
    ],
  },
  {
    group: 'Intrigue',
    skills: [
      'Alertness',
      'Conceal Object',
      'Disguise',
      'Eavesdrop',
      'Escape Artist',
      'Hide',
      'Pick Lock',
      'Pick Pocket',
      'Sabotage',
      'Search',
      'Sneak',
      'Track',
    ],
  },
  {
    group: 'Lore',
    skills: [
      'Criminal Underworld',
      'Culture',
      'History',
      'Magic',
      'Monsters',
      'Nature',
      'Psionics',
      'Religion',
      'Rumors',
      'Society',
      'Strategy',
      'Timescape',
    ],
  },
];

/** The key a skill is stored under in the sheet's `skills`: `handleAnimals` for *Handle Animals*. */
export function skillId(name: string): string {
  const words = name.split(/\s+/);
  return words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join('');
}

/** A skill adds this to a test it applies to. */
export const SKILL_BONUS = 2;

/** One of a creature's abilities: a power roll with three tiers, or an ability without a roll. */
export interface DrawSteelAbility {
  name: string;
  /** Heroic resource (or Malice) it costs. */
  cost?: number;
  /** E.g. `Melee, Strike, Weapon`. */
  keywords?: string;
  /** E.g. `Main action`, `Maneuver`, `Triggered action`. */
  action?: string;
  /** E.g. `Melee 1`, `3 cube within 10`. */
  distance?: string;
  target?: string;
  /** The power roll adds the highest of these characteristics (ids); none: the ability has no power roll. */
  characteristics?: string[];
  /** Results of tier 1 (11 or lower), tier 2 (12 to 16) and tier 3 (17 or higher). */
  tiers?: [string, string, string];
  /** Markdown: effects, triggers, spending. */
  effect?: string;
}

/** Draw Steel values of a sheet that the core has no field for, in `ext.drawsteel`. */
export interface DrawSteelData {
  /** Creatures; heroes take their level from their class. */
  level?: number;
  /** Heroes: Wrath, Focus, Piety, Essence… and how much they have. */
  heroicResource?: { name: string; value: number };
  victories?: number;
  surges?: number;
  recoveries?: { max: number; used: number };
  /** E.g. `1M`, `2`. */
  size?: string;
  stability?: number;
  /** Creatures: the damage of their free strike. */
  freeStrike?: number;
  /** Creatures: Minion, Horde, Platoon, Elite, Leader, Solo. */
  organization?: string;
  /** Creatures: Ambusher, Artillery, Brute, Controller, Defender, Harrier, Hexer, Mount, Support. */
  role?: string;
  /** Creatures: encounter value. */
  ev?: number;
  /** Creatures: e.g. `Goblin, Humanoid`. */
  keywords?: string;
  immunities?: string;
  weaknesses?: string;
  abilities?: DrawSteelAbility[];
}

export function drawSteelData(sheet: StatSheet): DrawSteelData {
  const data = sheet.ext?.[DRAW_STEEL];
  return data && typeof data === 'object' ? (data as DrawSteelData) : {};
}

/** The sheet change that merges `patch` into the Draw Steel data; `undefined` values are removed. */
export function withDrawSteel(sheet: StatSheet, patch: Partial<DrawSteelData>): Partial<StatSheet> {
  const next: Record<string, unknown> = { ...drawSteelData(sheet), ...patch };
  for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
  return { ext: { ...sheet.ext, [DRAW_STEEL]: next } };
}

export function characteristic(sheet: StatSheet, id: string): number {
  return sheet.attributes?.[id] ?? 0;
}

/** The bonus of an ability's power roll: its highest characteristic, or null without a power roll. */
export function powerRollBonus(sheet: StatSheet, ability: DrawSteelAbility): number | null {
  const ids = ability.characteristics ?? [];
  return ids.length ? Math.max(...ids.map((id) => characteristic(sheet, id))) : null;
}

export type Tier = 1 | 2 | 3;

/** The tier of a power roll total; a natural 19 or 20 (the two dice before bonuses) is always tier 3. */
export function powerTier(total: number, natural?: number): Tier {
  if (natural !== undefined && natural >= 19) return 3;
  return total <= 11 ? 1 : total <= 16 ? 2 : 3;
}

/** A roll of exactly two d10 (the power roll and tests, with edges and banes as bonuses). */
function isPowerRoll(result: DiceResult): boolean {
  const groups = result.dice.groups;
  return groups.length === 1 && groups[0].count === 2 && groups[0].sides === 10 && !groups[0].keep;
}

/** *Tier 2*, *Tier 3 · critical* under a power roll; null for other rolls. */
export function powerRollOutcome(result: DiceResult): string | null {
  if (!isPowerRoll(result)) return null;
  const natural = result.groups[0].rolls.reduce((a, b) => a + b, 0);
  const tier = powerTier(result.total, natural);
  return `Tier ${tier}${natural >= 19 ? ' · critical' : ''}`;
}

/** Half the maximum stamina, rounded down: at or below it a creature is winded. */
export function windedValue(maxStamina: number): number {
  return Math.floor(maxStamina / 2);
}

/** A third of the maximum stamina, rounded down: what spending a recovery heals. */
export function recoveryValue(maxStamina: number): number {
  return Math.floor(maxStamina / 3);
}

/**
 * *Winded* at half stamina or less; at 0 or less a hero is *Dying* (dead at minus the winded value) and a creature
 * is *Dead*. Null while healthy.
 */
export function staminaState(sheet: StatSheet): string | null {
  const { current, max } = sheet.hitPoints;
  if (current <= 0) {
    if (sheet.kind === 'creature') return 'Dead';
    return current <= -windedValue(max) ? 'Dead' : 'Dying';
  }
  return current <= windedValue(max) ? 'Winded' : null;
}

/** Spends a recovery: stamina goes up by the recovery value (not above the maximum). Null when none is left. */
export function spendRecovery(sheet: StatSheet): StatSheet | null {
  const recoveries = drawSteelData(sheet).recoveries;
  if (!recoveries || recoveries.used >= recoveries.max) return null;
  const hp = sheet.hitPoints;
  // From negative stamina a recovery heals from 0 up (Draw Steel: healing a dying hero starts at 0).
  const current = Math.min(hp.max, Math.max(hp.current, 0) + recoveryValue(hp.max));
  return {
    ...sheet,
    hitPoints: { ...hp, current },
    ...withDrawSteel(sheet, { recoveries: { ...recoveries, used: recoveries.used + 1 } }),
  };
}

/**
 * A respite (Draw Steel's long rest, after the core one restored stamina and resources): recoveries come back and
 * victories turn into experience.
 */
export function respite(sheet: StatSheet): { sheet: StatSheet; restored: string[] } {
  const data = drawSteelData(sheet);
  const restored: string[] = [];
  let next = sheet;
  if (data.recoveries?.used) {
    next = { ...next, ...withDrawSteel(next, { recoveries: { ...data.recoveries, used: 0 } }) };
    restored.push('Recoveries');
  }
  if (data.victories) {
    next = { ...next, xp: next.xp + data.victories, ...withDrawSteel(next, { victories: 0 }) };
    restored.push(`Victories as ${data.victories} XP`);
  }
  return { sheet: next, restored };
}

/** A new hero sheet: all characteristics 0, stamina 20, 8 recoveries, speed 5, size 1M. */
export function newDrawSteelSheet(name: string): StatSheet {
  return {
    type: 'statSheet',
    version: 1,
    kind: 'character',
    name,
    system: DRAW_STEEL,
    attributes: Object.fromEntries(CHARACTERISTICS.map((c) => [c.id, 0])),
    xp: 0,
    armorClass: 10,
    speed: 5,
    hitPoints: { current: 20, max: 20, temp: 0 },
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    savingThrowProficiencies: [],
    skills: {},
    proficiencies: [],
    features: [],
    attacks: [],
    statusEffects: [],
    concentration: null,
    ext: {
      [DRAW_STEEL]: {
        recoveries: { max: 8, used: 0 },
        heroicResource: { name: 'Heroic resource', value: 0 },
        victories: 0,
        surges: 0,
        size: '1M',
        stability: 0,
      } satisfies DrawSteelData,
    },
  };
}
