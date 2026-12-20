import { type GameSystem, dice } from '@dungeon-manager/host';
import {
  CHARACTERISTICS,
  DRAW_STEEL,
  DRAW_STEEL_CONDITIONS,
  newDrawSteelSheet,
  powerRollOutcome,
  respite,
  staminaState,
} from './rules';

/**
 * Draw Steel (MCDM), experimental: five characteristics that are their own bonus, tests and power rolls on 2d10 with
 * three tiers, edges and banes instead of advantage, stamina, recoveries, heroic resources and the respite.
 * See docs/concepts/Draw Steel.md
 */
export const drawSteelSystem: GameSystem = {
  id: DRAW_STEEL,
  name: 'Draw Steel',
  description:
    'Characteristics, 2d10 power rolls with tiers, edges and banes, stamina, recoveries and heroic resources.',
  extension: DRAW_STEEL,
  experimental: true,
  terms: {
    attributes: 'Characteristics',
    hitPoints: 'Stamina',
    hitPointsShort: 'Stamina',
    check: 'test',
    speedUnit: '',
    features: 'Features & Traits',
    proficiencies: 'Languages & Perks',
  },
  mechanics: {
    armorClass: false,
    // Heroes and creatures take turns side by side; the Director sets the order by hand.
    initiativeRoll: false,
    concentration: false,
    deathSaves: false,
    hitDice: false,
    currency: false,
    spells: false,
  },
  attributes: CHARACTERISTICS.map((c) => ({ ...c, min: -5, max: 10, initial: 0 })),
  attributeScores: false,
  attributeValue: (sheet, id) => sheet.attributes?.[id] ?? 0,
  withAttribute: (sheet, id, value) => ({ attributes: { ...sheet.attributes, [id]: value } }),
  attributeBonus: (sheet, id) => sheet.attributes?.[id] ?? 0,
  checkDice: (bonus) => dice(2, 10, bonus),
  defaultDice: dice(2, 10),
  // An edge adds 2 and a bane takes 2 away; a double edge or bane moves the tier instead (read it off the tier shown).
  commonRolls: [
    { label: 'Edge', notation: '2d10 + x + 2', keepName: true },
    { label: 'Bane', notation: '2d10 + x - 2', keepName: true },
  ],
  rollOutcome: powerRollOutcome,
  rests: {
    kinds: ['long'],
    labels: { short: 'Short rest', long: 'Respite' },
    hints: {
      short: '',
      long: 'Respite: stamina, recoveries and resources come back, victories become experience',
    },
    after: (sheet, kind) => (kind === 'long' ? respite(sheet) : { sheet, restored: [] }),
  },
  hitPointsState: staminaState,
  conditions: DRAW_STEEL_CONDITIONS,
  layout: {
    identity: ['drawsteel.identity'],
    header: ['attributes'],
    vitals: [
      'hitPoints',
      'drawsteel.recoveries',
      'speed',
      'drawsteel.size',
      'drawsteel.stability',
      'drawsteel.freeStrike',
      'xp',
      'drawsteel.victories',
    ],
    status: ['drawsteel.heroic', 'statusEffects', 'drawsteel.defenses'],
    columns: [
      ['drawsteel.skills', 'proficiencies'],
      ['drawsteel.abilities', 'resources'],
      ['features', 'equipment'],
    ],
  },
  newSheet: newDrawSteelSheet,
};
