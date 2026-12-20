import type { LibraryHit, LibrarySource, LibrarySourceKind } from '@dungeon-manager/host';

/**
 * The Steel Compendium as a library source: its features, abilities and perks (as feature cards) and its treasures (as
 * items), read from SteelCompendium/data-unified, `en/unified/json/{feature,perk,treasure}/…`, under the DRAW STEEL
 * Creator License. Like the bestiary (compendium.ts): one GitHub API request lists the files (cached for a day), and an
 * entry is loaded from raw.githubusercontent.com when it is shown.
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
  /** The name from the file name (`barbed-tail` becomes `Barbed Tail`); the file has the real one. */
  name: string;
  /** Where it is, e.g. `trait · devil`. */
  summary: string;
}

const KIND_FOLDERS: Record<LibrarySourceKind, string[]> = {
  features: ['feature', 'perk'],
  items: ['treasure'],
};

const titleCase = (slug: string) => slug.replace(/-/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** The files of a tree (the `tree` array of the GitHub trees API) that hold features and items, by kind. */
export function filesOfTree(tree: unknown): Record<LibrarySourceKind, LibraryFile[]> {
  const result: Record<LibrarySourceKind, LibraryFile[]> = { features: [], items: [] };
  if (!Array.isArray(tree)) return result;
  for (const item of tree) {
    const path = isRecord(item) && item.type === 'blob' ? asText(item.path) : '';
    if (!path.startsWith(ROOT) || !path.endsWith('.json')) continue;
    const parts = path.slice(ROOT.length).split('/');
    const kind = (Object.keys(KIND_FOLDERS) as LibrarySourceKind[]).find((k) => KIND_FOLDERS[k].includes(parts[0]));
    if (!kind) continue;
    result[kind].push({
      path,
      name: titleCase(parts[parts.length - 1].replace(/\.json$/, '')),
      summary: parts.slice(parts[0] === 'perk' ? 0 : 1, -1).join(' · ') || parts[0],
    });
  }
  for (const k of Object.keys(result) as LibrarySourceKind[])
    result[k].sort((a, b) => a.name.localeCompare(b.name) || a.path.localeCompare(b.path));
  return result;
}

type Fetch = (url: string, signal?: AbortSignal) => Promise<Response>;
const defaultFetch: Fetch = (url, signal) => fetch(url, { signal });

const CACHE_KEY = `drawsteel-library:${REPO}@${BRANCH}`;
const CACHE_MS = 86_400_000;
let index: Promise<Record<LibrarySourceKind, LibraryFile[]>> | undefined;

async function fetchIndex(fetcher: Fetch, signal?: AbortSignal) {
  try {
    const stored = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as {
      at: number;
      files: Record<LibrarySourceKind, LibraryFile[]>;
    } | null;
    if (stored && Date.now() - stored.at < CACHE_MS && stored.files.features?.length) return stored.files;
  } catch {
    // No stored copy.
  }
  const response = await fetcher(`https://api.github.com/repos/${REPO}/git/trees/${BRANCH}?recursive=1`, signal);
  if (response.status === 403 || response.status === 429)
    throw new Error('GitHub allows only a few list requests per hour without an account; try again later');
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${REPO}`);
  const files = filesOfTree(((await response.json()) as Json).tree);
  if (!files.features.length && !files.items.length) throw new Error(`no features or treasures found in ${REPO}`);
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), files }));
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
  if (!index) {
    index = fetchIndex(fetcher, signal);
    // A failed or aborted request is tried again on the next search.
    index.catch(() => (index = undefined));
  }
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return (await index)[kind]
    .filter((f) => words.every((w) => `${f.name} ${f.summary}`.toLocaleLowerCase().includes(w)))
    .slice(0, 50)
    .map((f) => ({ key: f.path, name: f.name, summary: f.summary }));
}

export function clearLibraryIndex(): void {
  index = undefined;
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

/** Turns a file into a feature (features) or an item (items). Throws when it has no name. */
export function entryOf(kind: LibrarySourceKind, json: Json) {
  const name = asText(json.name);
  if (!name) throw new Error('the file has no name');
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
  kinds: ['features', 'items'],
  search: (kind, query, signal) => searchLibrary(kind, query, signal),
  load: (kind, hit, signal) => loadLibraryEntry(kind, hit, signal),
};
