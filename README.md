# Draw Steel for Dungeon Manager

An experimental extension for [Dungeon Manager](https://github.com/jvonaesch/DungeonManager) that adds the **Draw Steel** game system: characteristics, tests and power rolls on 2d10 with tiers, edges and banes, stamina and recoveries, heroic resources, the respite, and an **example campaign** (_The Goblin Warren_, three level 1 heroes). The rules are described in [DOCS.md](DOCS.md).

## Use it

1. Download `draw-steel-<version>.dmext` from the [Releases](../../releases) page.
2. In Dungeon Manager open **Settings → App → Extensions → Import extension…**, pick the file and confirm. (The extension is code that runs inside the app: import it only from sources you trust.)
3. Turn on _Enable experimental features_ (App tab). Choose **Draw Steel** as the game system in _Settings → Play_, or open **Try the Draw Steel example** in the campaign picker.

Dungeon Manager is an independent product published under the DRAW STEEL Creator License and is not affiliated with MCDM Productions, LLC. DRAW STEEL © 2024 MCDM Productions, LLC.

## Steel Compendium

The extension adds the Steel Compendium as a creature source: _From Steel Compendium…_ in the initiative and party add cards, and _Search Steel Compendium_ in the library's stat sheets, search the monsters of the [Draw Steel bestiary data](https://github.com/SteelCompendium/data-bestiary-json) and create creature sheets. On first use Dungeon Manager asks whether to download the standard data (every stat block, once: one GitHub API request for the list, then each file from raw.githubusercontent.com, `downloadCompendium()`, the source's `download`) or to import JSON stat block files by hand; either way the creatures are kept on the device and searched there. _Settings → Extensions_ (the Draw Steel card) and _Source settings and data_ in the search update, import or remove them, and change the repository, branch and folders, keep icons or add a source note. Content is under the DRAW STEEL Creator License; the dialog shows the notice. Needs a Dungeon Manager version with creature sources (`src/compendium.ts` holds the parser; `src/test/fixtures` are real stat blocks for the tests).

The library's _Features_ and _Items_ get _Search Steel Compendium_ too: features, abilities, traits and perks (as feature cards) and treasures (as items) from [`data-unified`](https://github.com/SteelCompendium/data-unified). That repository is too large for one GitHub file list, so `src/librarySource.ts` reads its index files (`en/unified/md/_index/<type>.md`, cached for a day) and loads each entry's JSON when it is shown, all from raw.githubusercontent.com.

## Develop

The tests and the type check run against the real code of Dungeon Manager, which lives in `host/` (gitignored):

```sh
git clone --branch experimental/game-systems https://github.com/jvonaesch/DungeonManager host
(cd host && npm ci --ignore-scripts)
npm install
npm test            # rules, sheet and example campaign tests
npm run typecheck
npm run build       # dist/extension.js and dist/draw-steel-<version>.dmext
```

- `src/index.ts` exports the extension; `rules.ts`, `system.ts`, `sections.tsx` hold the rules, the game system and the sheet sections; `styles.css` their styles.
- The extension imports Dungeon Manager's building blocks only from `@dungeon-manager/host` (the host API, `src/extensions/external/hostApi.ts` in the app). The build leaves that module, `react` and `react/jsx-runtime` out; the app provides them when it runs the script.
- `example/` is the example campaign; `scripts/package.mjs` bundles it with the script and the styles into the `.dmext` file (JSON).
- To try a build, import `dist/draw-steel-<version>.dmext` into a running Dungeon Manager.

## Workflows

- **CI** (`.github/workflows/ci.yml`): format, lint, type check, tests and build on every push and pull request, against Dungeon Manager's `experimental/game-systems` branch (repository variable `HOST_REF`, or the manual run's input, changes it). The package is kept as a build artifact.
- **Release** (`.github/workflows/release.yml`): push a tag such as `v0.1.0` (or run the workflow with a version). It tests, builds and attaches `draw-steel-0.1.0.dmext` to a GitHub release. The tag's number is the package version.
