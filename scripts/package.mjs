// Packs dist/extension.js, the styles and the example campaign into dist/draw-steel-<version>.dmext (JSON), the file
// Dungeon Manager imports. Run by `npm run build`; the version comes from package.json or the EXTENSION_VERSION env.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// fileURLToPath, not .pathname: on Windows that is `/C:/…`, which is no path.
const root = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const version = (process.env.EXTENSION_VERSION || pkg.version).replace(/^v/, '');
const API_VERSION = 1; // the host API of Dungeon Manager this is built for (src/extensions/external/package.ts)

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const exampleDir = join(root, 'example');
const files = {};
for (const path of walk(exampleDir).sort()) {
  const rel = relative(exampleDir, path).split('\\').join('/');
  if (/\.(json|md)$/.test(rel)) files[rel] = readFileSync(path, 'utf8');
}

const bundle = {
  format: 'dungeon-manager-extension',
  apiVersion: API_VERSION,
  id: 'drawsteel',
  name: 'Draw Steel',
  version,
  description: 'The Draw Steel heroic fantasy RPG: characteristics, power rolls with tiers, heroic resources.',
  homepage: 'https://github.com/jvonaesch/dungeon-manager-draw-steel',
  script: readFileSync(join(root, 'dist/extension.js'), 'utf8'),
  styles: readFileSync(join(root, 'src/styles.css'), 'utf8'),
  examples: [{ id: 'drawsteel', label: 'Draw Steel example', folder: 'Draw Steel Example', files }],
};

const out = join(root, `dist/draw-steel-${version}.dmext`);
writeFileSync(out, JSON.stringify(bundle));
console.log(
  `${relative(root, out)}: ${(statSync(out).size / 1024).toFixed(0)} KB, ${Object.keys(files).length} example files`,
);
