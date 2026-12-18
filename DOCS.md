---
tags: [concept]
status: experimental
---

# Draw Steel

Back to [[index]] · Code: `src/extensions/drawsteel/` (`rules.ts`, `system.ts`, `sections.tsx`), `src/styles/draw-steel.css` · Example: `examples/draw-steel-campaign/` · Status: experimental

An experimental first-party extension for the Draw Steel RPG (MCDM). It is the test of the [[Game Systems]] split: everything it does goes through the same registry as D&D 5e, and it will move out of the core code later. It is offered only while experimental features are on ([[Settings#Experimental features]]); a campaign that already uses it keeps it.

## Rules it knows

- **Characteristics** Might, Agility, Reason, Intuition, Presence (−5 to 10), stored in the sheet's `attributes`. The value is the bonus.
- **Tests and power rolls** roll 2d10 plus a characteristic. The dice popup names the **tier** under the total: tier 1 at 11 or less, tier 2 from 12 to 16, tier 3 from 17; a natural 19 or 20 is always tier 3 and critical.
- **Edges and banes** replace advantage: _Common rolls_ default to _Edge_ (`2d10 + x + 2`) and _Bane_ (`2d10 + x - 2`). A double edge or bane moves the tier by one; that is read off the tier shown, not rolled.
- **Stamina** is the hit points (`hitPoints`), named Stamina. At half or less the sheet says _Winded_; at 0 or less a hero is _Dying_ (dead at minus the winded value) and a creature is _Dead_.
- **Recoveries**: _Spend_ heals a third of the maximum stamina (from 0 when dying).
- **Respite** (the only rest): stamina, recoveries and resources come back, and Victories become experience.
- No armor class, initiative roll, concentration, death saves, hit dice or coins. The turn order is set by hand (heroes and creatures take turns side by side).
- **Conditions** offered for status effects: Bleeding, Dazed, Frightened, Grabbed, Prone, Restrained, Slowed, Taunted, Weakened.

## Stat sheet

Sections: `drawsteel.identity` (hero: ancestry, class and level in `race` and `classes`; creature: level, organization, role, keywords, EV), `attributes`, `hitPoints`, `drawsteel.recoveries`, `speed` (squares), `drawsteel.size`, `drawsteel.stability`, `drawsteel.freeStrike` (creatures), `xp` and `drawsteel.victories` (heroes), `drawsteel.heroic` (heroes: heroic resource and surges side by side; also registered alone as `drawsteel.heroicResource` and `drawsteel.surges`), `statusEffects`, `drawsteel.defenses` (immunity, weakness), `drawsteel.skills` (by skill group, +2), `proficiencies` (_Languages & Perks_), `drawsteel.abilities`, `resources`, `features`, `equipment`.

**Abilities** have keywords, an action, distance and target, an optional cost (heroic resource, or Malice for creatures), the characteristics their power roll may use (the highest counts), three tier results and an effect in markdown. The roll button rolls the power roll and marks the tier reached on the ability.

## Data

Draw Steel values without a core field are kept in `ext.drawsteel` (`DrawSteelData` in `rules.ts`): `level`, `heroicResource` (`name`, `value`), `victories`, `surges`, `recoveries` (`max`, `used`), `size`, `stability`, `freeStrike`, `organization`, `role`, `ev`, `keywords`, `immunities`, `weaknesses`, `abilities`. Skills are stored in `skills` by camel-case name (`handleAnimals`: 1). Sheets record `"system": "drawsteel"` and leave out unused D&D fields ([[Stat Sheet Format#Game systems]]).

## Example campaign

_The Goblin Warren_ for three level 1 heroes (`examples/draw-steel-campaign/`, opened with _Try the Draw Steel example_ in the campaign picker). Its stat blocks and texts are written for the example. `cards/warren-cards.json` holds the key foes and the _Goblin Gamble sparks_ table, rewritten with Draw Steel conditions; Snik's _Goblin Gamble_ ability and the DM summary embed it (`![[warren-cards#Goblin Gamble sparks]]`).

## Licence

Dungeon Manager is an independent product published under the DRAW STEEL Creator License and is not affiliated with MCDM Productions, LLC. DRAW STEEL © 2024 MCDM Productions, LLC. The notice is the extension's `attribution`, shown in Settings while it is on.

## Not built yet

Malice and the Director's economy, per-turn heroic resource gain, edges and banes as tier shifts, side-based turn order, negotiation and montage tests, kits and the class advancement tables.

## Related

- [[Game Systems]], [[Extension Packs]], [[Stat Sheet View]], [[Dice Roller]]
