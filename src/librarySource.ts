import type { LibraryHit, LibrarySource, LibrarySourceKind } from '@dungeon-manager/host';
import { CHARACTERISTICS, type DrawSteelAbility } from './rules';

/**
 * The Steel Compendium as a library source: its features, traits and perks (as feature cards), its abilities (a library tab of their own) and its treasures (as
 * items), read from SteelCompendium/data-unified, `en/unified/json/{feature,perk,treasure}/…`, under the DRAW STEEL
 * Creator License. The compendium's index files list the entries (cached for a day), and an entry is loaded from
 * raw.githubusercontent.com when it is shown.
 */

const REPO = 'SteelCompendium/data-unified';
const BRANCH = 'main';
const ROOT = 'en/unified/json/';
const SOURCE = 'Steel Compendium';

type Json = Record<string, unknown>;
const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const asText = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export interface LibraryFile {
  path: string;
  name: string;
  /** Where it is, e.g. `trait · devil`. */
  summary: string;
}

/** The index files (`en/unified/md/_index/<type>.md`) that list each kind. */
const KIND_INDEXES: Record<LibrarySourceKind, string[]> = {
  // The abilities (`feature/ability`) are a kind of their own: the library has a tab for them, and they are dragged onto
  // the abilities section instead of becoming feature cards.
  features: ['feature', 'trait', 'perk'],
  items: ['treasure'],
  abilities: ['ability'],
};

/**
 * The entries of an index file of the compendium: a Markdown list of links, `- [Black Ash Dart](../treasure/1st-echelon
 * /consumable/black-ash-dart.md)`. Each becomes the path of its JSON file and a summary from its folders.
 */
export function filesOfIndex(markdown: string): LibraryFile[] {
  const files: LibraryFile[] = [];
  for (const match of markdown.matchAll(/^\s*[-*]\s+\[(.+)\]\(\.\.\/([^)\s]+)\.md\)\s*$/gm)) {
    const name = match[1].trim().replace(/^"(.*)"$/, '$1');
    const relative = decodeURIComponent(match[2]);
    const parts = relative.split('/');
    files.push({
      path: `${ROOT}${relative}.json`,
      name,
      summary: parts.slice(parts[0] === 'perk' ? 0 : parts[1] === 'ability' ? 2 : 1, -1).join(' · ') || parts[0],
    });
  }
  return files;
}

type Fetch = (url: string, signal?: AbortSignal) => Promise<Response>;
const defaultFetch: Fetch = (url, signal) => fetch(url, { signal });

const RAW = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/`;
const CACHE_KEY = `drawsteel-library-index-2:${REPO}@${BRANCH}`;
const CACHE_MS = 86_400_000;
const indexes: Partial<Record<LibrarySourceKind, Promise<LibraryFile[]>>> = {};

/**
 * The entries of a kind, from the compendium's index files on raw.githubusercontent.com (no API limit; the GitHub
 * file list of this repository is too large and cut off). Cached for a day.
 */
async function fetchIndex(kind: LibrarySourceKind, fetcher: Fetch, signal?: AbortSignal): Promise<LibraryFile[]> {
  const key = `${CACHE_KEY}:${kind}`;
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? 'null') as { at: number; files: LibraryFile[] } | null;
    if (stored && Date.now() - stored.at < CACHE_MS && stored.files.length) return stored.files;
  } catch {
    // No stored copy.
  }
  const lists = await Promise.all(
    KIND_INDEXES[kind].map(async (type) => {
      const response = await fetcher(`${RAW}en/unified/md/_index/${type}.md`, signal);
      if (!response.ok) throw new Error(`GitHub answered ${response.status} for the ${type} index of ${REPO}`);
      return filesOfIndex(await response.text());
    }),
  );
  const seen = new Set<string>();
  const files = lists
    .flat()
    .filter((f) => !seen.has(f.path) && !!seen.add(f.path))
    .sort((a, b) => a.name.localeCompare(b.name) || a.path.localeCompare(b.path));
  if (!files.length) throw new Error(`no ${kind === 'items' ? 'treasures' : kind} found in ${REPO}`);
  try {
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), files }));
  } catch {
    // Too large or not allowed: fetched again next time.
  }
  return files;
}

export async function searchLibrary(
  kind: LibrarySourceKind,
  query: string,
  signal?: AbortSignal,
  fetcher: Fetch = defaultFetch,
): Promise<LibraryHit[]> {
  let index = indexes[kind];
  if (!index) {
    index = indexes[kind] = fetchIndex(kind, fetcher, signal);
    // A failed or aborted request is tried again on the next search.
    index.catch(() => delete indexes[kind]);
  }
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return (await index)
    .filter((f) => words.every((w) => `${f.name} ${f.summary}`.toLocaleLowerCase().includes(w)))
    .map((f) => ({ key: f.path, name: f.name, summary: f.summary }));
}

export function clearLibraryIndex(): void {
  for (const kind of Object.keys(indexes) as LibrarySourceKind[]) delete indexes[kind];
}

/** `[text](scc.v1:…)` cross references become their text. */
export const stripLinks = (text: string): string => text.replace(/\[([^\]]*)\]\((?:scc|scdc)[^)]*\)/g, '$1');

/** The Markdown text of a stat block feature, ability, perk or treasure file. */
export function textOf(json: Json): string {
  const metadata = isRecord(json.metadata) ? json.metadata : {};
  const own = asText(metadata.content) || asText(json.content);
  if (own) return stripLinks(own);
  const effects = (Array.isArray(json.effects) ? json.effects : []).filter(isRecord);
  const parts: string[] = [];
  for (const effect of effects) {
    const label =
      asText(effect.cost) || (asText(effect.name) && asText(effect.name) !== 'Effect' ? asText(effect.name) : '');
    if (asText(effect.effect)) parts.push(label ? `**${label}:** ${asText(effect.effect)}` : asText(effect.effect));
    for (const nested of (Array.isArray(effect.features) ? effect.features : []).filter(isRecord))
      parts.push(`**${asText(nested.name)}**\n\n${textOf(nested)}`);
  }
  const cost = asText(json.cost);
  return stripLinks([cost ? `**Cost:** ${cost}` : '', ...parts].filter(Boolean).join('\n\n'));
}

const cleanList = (v: unknown): string =>
  (Array.isArray(v) ? v : [])
    .map((k) => stripLinks(asText(k)))
    .filter((k) => k && k !== '-')
    .join(', ');

/**
 * An ability file as an ability of the abilities section (cost, keywords, action, distance, target, the power roll with
 * its tiers, trigger and effects as Markdown), plus its text as the preview of the library.
 */
export function abilityOf(json: Json): DrawSteelAbility & { description: string } {
  const effects = (Array.isArray(json.effects) ? json.effects : []).filter(isRecord);
  const roll = effects.find((e) => asText(e.roll) && asText(e.tier1));
  const parts: string[] = [];
  const flavor = stripLinks(asText(json.flavor));
  if (flavor) parts.push(`*${flavor}*`);
  const trigger = stripLinks(asText(json.trigger));
  if (trigger) parts.push(`**Trigger:** ${trigger}`);
  for (const effect of effects) {
    const text = stripLinks(asText(effect.effect));
    if (effect === roll || !text) continue;
    const named = asText(effect.name) !== 'Effect' ? asText(effect.name) : '';
    const label = stripLinks(asText(effect.cost) || named);
    parts.push(`**${label || 'Effect'}:** ${text}`);
  }
  const rollText = roll ? stripLinks(asText(roll.roll)) : '';
  const characteristics = CHARACTERISTICS.filter((c) => new RegExp(c.name, 'i').test(rollText)).map((c) => c.id);
  const tiers: [string, string, string] | undefined = roll
    ? [stripLinks(asText(roll.tier1)), stripLinks(asText(roll.tier2)), stripLinks(asText(roll.tier3))]
    : undefined;
  // A roll that names no characteristic is kept as text, so that nothing is lost.
  if (tiers && !characteristics.length)
    parts.push(`**${rollText}:** ≤11: ${tiers[0]}; 12-16: ${tiers[1]}; 17+: ${tiers[2]}`);
  const cost = parseInt(asText(json.cost), 10);
  const metadata = isRecord(json.metadata) ? json.metadata : {};
  const action = stripLinks(asText(json.usage) || asText(metadata.action_type) || asText(json.ability_type));
  const keywords = cleanList(json.keywords);
  const distance = stripLinks(asText(json.distance));
  const target = stripLinks(asText(json.target));
  return {
    name: asText(json.name),
    ...(Number.isFinite(cost) ? { cost } : {}),
    ...(keywords ? { keywords } : {}),
    ...(action ? { action } : {}),
    ...(distance ? { distance } : {}),
    ...(target ? { target } : {}),
    ...(tiers && characteristics.length ? { characteristics, tiers } : {}),
    ...(parts.length ? { effect: parts.join('\n\n') } : {}),
    description: textOf(json),
  };
}

/** Turns a file into a feature, an item or an ability. Throws when it has no name. */
export function entryOf(kind: LibrarySourceKind, json: Json) {
  const name = asText(json.name);
  if (!name) throw new Error('the file has no name');
  if (kind === 'abilities') return { ...abilityOf(json) };
  const text = textOf(json);
  if (kind === 'features') return { name, description: text, source: SOURCE };
  const keywords = (Array.isArray(json.keywords) ? json.keywords : []).map(asText).filter((k) => k && k !== '-');
  const type = asText(json.treasure_type);
  const echelon = asText(json.echelon);
  return {
    name,
    quantity: 1,
    ...(text ? { notes: text } : {}),
    ...(echelon ? { rarity: `Echelon ${echelon}` } : {}),
    ...(type || keywords.length ? { tags: [type, ...keywords.map(stripLinks)].filter(Boolean) } : {}),
  };
}

export async function loadLibraryEntry(
  kind: LibrarySourceKind,
  hit: LibraryHit,
  signal?: AbortSignal,
  fetcher: Fetch = defaultFetch,
) {
  const path = hit.key.split('/').map(encodeURIComponent).join('/');
  const response = await fetcher(`https://raw.githubusercontent.com/${REPO}/${BRANCH}/${path}`, signal);
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  return entryOf(kind, (await response.json()) as Json);
}

export const steelCompendiumLibrary: LibrarySource = {
  id: 'steel-compendium',
  name: SOURCE,
  homepage: 'https://steelcompendium.io',
  attribution:
    'The Steel Compendium is an independent product published under the DRAW STEEL Creator License and is not affiliated with MCDM Productions, LLC. DRAW STEEL © 2024 MCDM Productions, LLC.',
  kinds: ['features', 'items', 'abilities'],
  search: (kind, query, signal) => searchLibrary(kind, query, signal),
  load: (kind, hit, signal) => loadLibraryEntry(kind, hit, signal),
};
