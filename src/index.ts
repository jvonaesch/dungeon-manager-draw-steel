import type { Extension } from '@dungeon-manager/host';
import { steelCompendiumSource } from './compendium';
import { steelCompendiumLibrary } from './librarySource';
import { DRAW_STEEL } from './rules';
import { DRAW_STEEL_SECTIONS } from './sections';
import { drawSteelSystem } from './system';

/**
 * Draw Steel, an experimental extension for Dungeon Manager: the system, its sheet sections and (in the package) an
 * example campaign. Built as a `.dmext` package by `scripts/package.mjs`; see README.md
 */
const drawSteelExtension: Extension = {
  id: DRAW_STEEL,
  name: 'Draw Steel',
  description: 'The Draw Steel heroic fantasy RPG: characteristics, power rolls with tiers, heroic resources.',
  experimental: true,
  attribution:
    'Dungeon Manager is an independent product published under the DRAW STEEL Creator License and is not affiliated with MCDM Productions, LLC. DRAW STEEL © 2024 MCDM Productions, LLC.',
  systems: [drawSteelSystem],
  sections: DRAW_STEEL_SECTIONS,
  creatureSources: [steelCompendiumSource],
  librarySources: [steelCompendiumLibrary],
};

// The app reads `default` from the bundle (see docs/concepts/External Extensions.md in Dungeon Manager).
export default drawSteelExtension;
