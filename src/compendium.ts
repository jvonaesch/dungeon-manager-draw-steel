import type { CreatureHit, CreatureSource, SourceOptions, StatSheet } from '@dungeon-manager/host';
import { parseDataFile } from '@dungeon-manager/host';
import { CHARACTERISTICS, DRAW_STEEL } from './rules';

/**
 * The Steel Compendium as a creature source (see docs/concepts/Creature Sources.md in Dungeon Manager): the monsters
 * of the Draw Steel bestiary, published as one JSON file per creature in the repository
 * SteelCompendium/data-bestiary-json (`Monsters/<family>/Statblocks/<name>.json`) under the DRAW STEEL Creator
 * License. There is no bulk file or release a web page can fetch, so the list of files comes from one GitHub API
 * request (cached for a day) and the files come from raw.githubusercontent.com. The app offers to download them all once
 * (`download`, the standard data kept on the device); the same JSON files can be imported by hand instead.
 */

export const DEFAULT_OPTIONS = {
  repo: 'SteelCompendium/data-bestiary-json',
  branch: 'main',
  folder: 'Monsters',
  statblocks: 'Statblocks',
  icons: false,
  sourceNote: true,
} as const;

const ORGANIZATIONS = ['Minion', 'Horde', 'Platoon', 'Elite', 'Leader', 'Solo'];

type Json = Record<string, unknown>;

const asText = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const asList = (v: unknown): string[] => (Array.isArray(v) ? v.map(asText).filter((x) => x && x !== '-') : []);
const asNumber = (v: unknown): number | undefined => {
  const n = parseInt(asText(v), 10);
  return Number.isFinite(n) ? n : undefined;
};
const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Whether a parsed JSON value is a Steel Compendium stat block. */
export function isStatblock(value: unknown): value is Json {
  return (
    isRecord(value) && Array.isArray(value.features) && value.stamina !== undefined && typeof value.name === 'string'
  );
}

function option<K extends keyof typeof DEFAULT_OPTIONS>(options: SourceOptions, key: K): (typeof DEFAULT_OPTIONS)[K] {
  const value = options[key];
  return (
    typeof value === typeof DEFAULT_OPTIONS[key] && value !== '' ? value : DEFAULT_OPTIONS[key]
  ) as (typeof DEFAULT_OPTIONS)[K];
}

/** `Horde Harrier` becomes organization Horde and role Harrier; `Leader` is an organization of its own. */
function organizationAndRole(roles: string[]): { organization?: string; role?: string } {
  const [first = ''] = roles;
  const [head, ...rest] = first.split(/\s+/);
  if (ORGANIZATIONS.includes(head)) return { organization: head, role: rest.join(' ') || undefined };
  return { role: first || undefined };
}

/** The sentence form of one effect of an ability (`**2 Malice:** …`, `**Special:** …`). */
function effectText(effect: Json): string {
  const text = asText(effect.effect);
  const label = asText(effect.cost) || (asText(effect.name) !== 'Effect' ? asText(effect.name) : '');
  return label ? `**${label}:** ${text}` : text;
}

function abilityOf(feature: Json, characteristics: Record<string, number>, icons: boolean) {
  const effects = (Array.isArray(feature.effects) ? feature.effects : []).filter(isRecord);
  const roll = effects.find((e) => asText(e.roll) && asText(e.tier1));
  const parts: string[] = [];
  const trigger = asText(feature.trigger);
  if (trigger) parts.push(`**Trigger:** ${trigger}`);

  let matching: string[] | undefined;
  let tiers: [string, string, string] | undefined;
  if (roll) {
    tiers = [asText(roll.tier1), asText(roll.tier2), asText(roll.tier3)];
    // The compendium gives the bonus (`Power Roll + 2`), the sheet the characteristics the roll may use.
    const bonus = asNumber(
      asText(roll.roll)
        .match(/([+-]\s*\d+)/)?.[1]
        ?.replace(/\s+/g, ''),
    );
    matching = CHARACTERISTICS.filter((c) => characteristics[c.id] === bonus).map((c) => c.id);
    if (!matching.length) {
      // No characteristic gives that bonus: keep the roll as text so nothing is lost.
      parts.push(`**${asText(roll.roll)}:** 11 or less: ${tiers[0]}; 12-16: ${tiers[1]}; 17+: ${tiers[2]}`);
      tiers = undefined;
      matching = undefined;
    }
  }
  for (const effect of effects) if (effect !== roll && asText(effect.effect)) parts.push(effectText(effect));

  const name = asText(feature.name);
  const usage = asText(feature.usage);
  const type = asText(feature.ability_type);
  return {
    name: icons && asText(feature.icon) ? `${asText(feature.icon)} ${name}` : name,
    cost: asNumber(feature.cost),
    keywords: asList(feature.keywords).join(', ') || undefined,
    // Villain actions have no action type ("-"): the sheet shows which one it is instead.
    action: (usage && usage !== '-' ? usage : type) || undefined,
    distance: asText(feature.distance) || undefined,
    target: asText(feature.target) || undefined,
    characteristics: matching,
    tiers,
    effect: parts.join('\n\n') || undefined,
  };
}

function withoutUndefined<T extends Json>(object: T): T {
  return Object.fromEntries(Object.entries(object).filter(([, v]) => v !== undefined)) as T;
}

/** Turns a Steel Compendium stat block into a Draw Steel stat sheet (a creature). Throws when it is not valid. */
export function statblockToSheet(statblock: Json, options: SourceOptions = {}): StatSheet {
  const icons = option(options, 'icons');
  const characteristics: Record<string, number> = {};
  for (const c of CHARACTERISTICS) characteristics[c.id] = asNumber(statblock[c.id]) ?? 0;

  const features: { name: string; description: string }[] = [];
  const abilities: ReturnType<typeof abilityOf>[] = [];
  for (const feature of (statblock.features as unknown[]).filter(isRecord)) {
    if (asText(feature.feature_type) === 'ability') abilities.push(abilityOf(feature, characteristics, icons));
    else {
      const description = (Array.isArray(feature.effects) ? feature.effects : [])
        .filter(isRecord)
        .map(effectText)
        .filter(Boolean)
        .join('\n\n');
      const name = asText(feature.name);
      features.push({ name: icons && asText(feature.icon) ? `${asText(feature.icon)} ${name}` : name, description });
    }
  }
  const withCaptain = asText(statblock.with_captain);
  if (withCaptain) features.push({ name: 'With Captain', description: withCaptain });

  const stamina = asNumber(statblock.stamina) ?? 1;
  const { organization, role } = organizationAndRole(asList(statblock.roles));
  const notes = [
    asText(statblock.movement) ? `Movement: ${asText(statblock.movement)}.` : '',
    option(options, 'sourceNote') ? 'From the Steel Compendium (DRAW STEEL Creator License).' : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const raw = {
    type: 'statSheet',
    version: 1,
    kind: 'creature',
    name: asText(statblock.name),
    system: DRAW_STEEL,
    attributes: characteristics,
    speed: asNumber(statblock.speed) ?? 5,
    hitPoints: { current: stamina, max: stamina, temp: 0 },
    features,
    ...(notes ? { notes } : {}),
    ext: {
      [DRAW_STEEL]: withoutUndefined({
        level: asNumber(statblock.level),
        organization,
        role,
        keywords: asList(statblock.ancestry).join(', ') || undefined,
        ev: asNumber(statblock.ev),
        size: asText(statblock.size) || undefined,
        stability: asNumber(statblock.stability),
        freeStrike: asNumber(statblock.free_strike),
        immunities: asList(statblock.immunities).join(', ') || undefined,
        weaknesses: asList(statblock.weaknesses).join(', ') || undefined,
        abilities: abilities.map(withoutUndefined),
      }),
    },
  };
  const parsed = parseDataFile(JSON.stringify(raw));
  if (parsed.status !== 'valid' || parsed.type !== 'statSheet')
    throw new Error(`${raw.name} is not a valid stat sheet`);
  return parsed.data as StatSheet;
}

/** Reads a downloaded file: one stat block, or a list of them. Throws a readable error for anything else. */
export function parseCompendiumFile(_name: string, text: string, options: SourceOptions = {}): StatSheet[] {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('not JSON (only the JSON files of the Steel Compendium can be read; Markdown is not supported)');
  }
  const blocks = (Array.isArray(json) ? json : [json]).filter(isStatblock);
  if (blocks.length === 0) throw new Error('no stat block in it (looked for a name, stamina and features)');
  return blocks.map((b) => statblockToSheet(b, options));
}

// ---- Online: the list of files from GitHub, a creature from raw.githubusercontent.com ----

export interface CompendiumEntry {
  path: string;
  name: string;
  /** The family folder, e.g. `Goblins`. */
  family: string;
}

type Fetch = (url: string, signal?: AbortSignal) => Promise<Response>;

const INDEX_DAYS = 1;
const indexes = new Map<string, Promise<CompendiumEntry[]>>();

function checkRepo(options: SourceOptions): { repo: string; branch: string; folder: string; statblocks: string } {
  const repo = option(options, 'repo').trim();
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error(`“${repo}” is not a repository (owner/name)`);
  return {
    repo,
    branch: option(options, 'branch').trim(),
    folder: option(options, 'folder').replace(/^\/+|\/+$/g, ''),
    statblocks: option(options, 'statblocks').replace(/^\/+|\/+$/g, ''),
  };
}

/** The stat block files of a repository tree (`tree` is the `tree` array of the GitHub trees API). */
export function entriesOfTree(tree: unknown, folder: string, statblocks: string): CompendiumEntry[] {
  if (!Array.isArray(tree)) return [];
  const entries: CompendiumEntry[] = [];
  const prefix = folder ? `${folder}/` : '';
  for (const item of tree) {
    const path = isRecord(item) && item.type === 'blob' ? asText(item.path) : '';
    if (!path.endsWith('.json') || !path.startsWith(prefix)) continue;
    const parts = path.slice(prefix.length).split('/');
    if (statblocks && !parts.slice(0, -1).includes(statblocks)) continue;
    entries.push({
      path,
      name: parts[parts.length - 1].replace(/\.json$/, ''),
      family: parts.length > 2 ? parts[0] : '',
    });
  }
  return entries.sort((a, b) => a.name.localeCompare(b.name));
}

async function fetchIndex(options: SourceOptions, fetcher: Fetch, signal?: AbortSignal): Promise<CompendiumEntry[]> {
  const { repo, branch, folder, statblocks } = checkRepo(options);
  const key = `drawsteel-compendium:${repo}@${branch}/${folder}/${statblocks}`;
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? 'null') as { at: number; entries: CompendiumEntry[] } | null;
    if (stored && Date.now() - stored.at < INDEX_DAYS * 86_400_000 && stored.entries.length) return stored.entries;
  } catch {
    // No stored copy.
  }
  const response = await fetcher(
    `https://api.github.com/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    signal,
  );
  if (response.status === 403 || response.status === 429)
    throw new Error(
      'GitHub allows only a few list requests per hour without an account; try again later or import files',
    );
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${repo}@${branch}`);
  const entries = entriesOfTree(((await response.json()) as Json).tree, folder, statblocks);
  if (entries.length === 0)
    throw new Error(`no stat blocks found under ${folder || '/'}/…/${statblocks}/ in ${repo}@${branch}`);
  try {
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), entries }));
  } catch {
    // Too large or not allowed: it is fetched again next time.
  }
  return entries;
}

export async function searchCompendium(
  query: string,
  options: SourceOptions,
  signal?: AbortSignal,
  fetcher: Fetch = (url, s) => fetch(url, { signal: s }),
): Promise<CreatureHit[]> {
  const { repo, branch, folder, statblocks } = checkRepo(options);
  const key = `${repo}@${branch}/${folder}/${statblocks}`;
  let index = indexes.get(key);
  if (!index) {
    index = fetchIndex(options, fetcher, signal);
    indexes.set(key, index);
    // A failed or aborted request is tried again on the next search.
    index.catch(() => indexes.delete(key));
  }
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const entries = await index;
  return entries
    .filter((e) => words.every((w) => `${e.name} ${e.family}`.toLocaleLowerCase().includes(w)))
    .slice(0, 50)
    .map((e) => ({ key: e.path, name: e.name, summary: e.family || undefined }));
}

export async function loadCompendium(
  hit: CreatureHit,
  options: SourceOptions,
  signal?: AbortSignal,
  fetcher: Fetch = (url, s) => fetch(url, { signal: s }),
): Promise<StatSheet> {
  const { repo, branch } = checkRepo(options);
  const path = hit.key.split('/').map(encodeURIComponent).join('/');
  const response = await fetcher(
    `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(branch)}/${path}`,
    signal,
  );
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  return parseCompendiumFile(hit.key, await response.text(), options)[0];
}

/** Files downloaded at once while getting the whole bestiary (raw.githubusercontent.com has no rate limit for this). */
const PARALLEL = 8;

/**
 * Downloads every stat block of the repository (the source's standard data): one list request, then each file from
 * raw.githubusercontent.com, a few at a time. Files that cannot be read are skipped; it fails only when none can.
 */
export async function downloadCompendium(
  options: SourceOptions,
  onProgress: (done: number, total: number) => void,
  signal?: AbortSignal,
  fetcher: Fetch = (url, s) => fetch(url, { signal: s }),
): Promise<StatSheet[]> {
  const { repo, branch } = checkRepo(options);
  const entries = await fetchIndex(options, fetcher, signal);
  const sheets: StatSheet[] = [];
  let done = 0;
  let failed = 0;
  let next = 0;
  onProgress(0, entries.length);
  const worker = async () => {
    while (next < entries.length) {
      if (signal?.aborted) throw new Error('Cancelled');
      const entry = entries[next++];
      const path = entry.path.split('/').map(encodeURIComponent).join('/');
      try {
        const response = await fetcher(
          `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(branch)}/${path}`,
          signal,
        );
        if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
        sheets.push(...parseCompendiumFile(entry.path, await response.text(), options));
      } catch (e) {
        if (signal?.aborted) throw e;
        failed++;
      }
      onProgress(++done, entries.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, entries.length) }, worker));
  if (sheets.length === 0) throw new Error(`none of the ${failed} stat blocks could be read`);
  return sheets.sort((a, b) => a.name.localeCompare(b.name));
}

export function clearCompendiumIndexes(): void {
  indexes.clear();
}

export const steelCompendiumSource: CreatureSource = {
  id: 'steel-compendium',
  name: 'Steel Compendium',
  description: 'The Draw Steel bestiary of the Steel Compendium: every monster as a stat sheet.',
  homepage: 'https://steelcompendium.io',
  attribution:
    'The Steel Compendium is an independent product published under the DRAW STEEL Creator License and is not affiliated with MCDM Productions, LLC. DRAW STEEL © 2024 MCDM Productions, LLC.',
  fileAccept: '.json,application/json',
  options: [
    {
      id: 'repo',
      label: 'Repository',
      type: 'text',
      default: DEFAULT_OPTIONS.repo,
      hint: 'GitHub repository (owner/name) with the JSON stat blocks. Use a fork or another copy of the data here.',
    },
    { id: 'branch', label: 'Branch or tag', type: 'text', default: DEFAULT_OPTIONS.branch },
    {
      id: 'folder',
      label: 'Folder',
      type: 'text',
      default: DEFAULT_OPTIONS.folder,
      hint: 'Only files below this folder are listed; the first folder under it is the family (Goblins).',
    },
    {
      id: 'statblocks',
      label: 'Stat block folder name',
      type: 'text',
      default: DEFAULT_OPTIONS.statblocks,
      hint: 'Only files inside a folder of this name are stat blocks. Leave it empty to take every JSON file.',
    },
    {
      id: 'icons',
      label: 'Keep the icons in names',
      type: 'boolean',
      default: DEFAULT_OPTIONS.icons,
      hint: 'Puts the compendium’s emoji (🗡, ⭐️) before the names of abilities and traits.',
    },
    {
      id: 'sourceNote',
      label: 'Add a source note',
      type: 'boolean',
      default: DEFAULT_OPTIONS.sourceNote,
      hint: 'Adds “From the Steel Compendium” and the movement types to the notes of the new stat sheet.',
    },
  ],
  download: {
    from: 'github.com/SteelCompendium/data-bestiary-json',
    url: 'https://github.com/SteelCompendium/data-bestiary-json',
    note: 'About 400 stat blocks of the Draw Steel bestiary, published by the Steel Compendium under the DRAW STEEL Creator License; it takes a minute. The Repository and Branch settings say where they come from.',
    run: (options, onProgress, signal) => downloadCompendium(options, onProgress, signal),
  },
  search: (query, options, signal) => searchCompendium(query, options, signal),
  load: (hit, options, signal) => loadCompendium(hit, options, signal),
  parseFile: parseCompendiumFile,
};
