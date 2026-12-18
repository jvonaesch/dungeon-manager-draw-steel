import { parseDataFile, serializeDataFile } from '@dungeon-manager/host';
import { drawSteelExampleFiles } from './test/exampleFiles';
import { describe, expect, it } from 'vitest';

describe('Draw Steel example campaign', () => {
  it('is a Draw Steel campaign', () => {
    expect(JSON.parse(drawSteelExampleFiles['.dungeon-manager/campaign.json']).system).toBe('drawsteel');
  });

  it('has only valid data files; stat sheets are saved without D&D defaults', () => {
    const json = Object.entries(drawSteelExampleFiles).filter(
      ([p]) => p.endsWith('.json') && !p.startsWith('.dungeon-manager/'),
    );
    expect(json.length).toBeGreaterThan(10);
    for (const [path, text] of json) {
      const parsed = parseDataFile(text);
      expect(parsed.status, path).toBe('valid');
      // Sheets leave out the D&D fields they do not use, so reading and saving adds nothing.
      if (parsed.status === 'valid' && parsed.type === 'statSheet')
        expect(JSON.parse(serializeDataFile(parsed.data)), path).toEqual(JSON.parse(text));
    }
  });

  it('links only to files that exist', () => {
    const names = new Set(
      Object.keys(drawSteelExampleFiles).map((p) =>
        p
          .split('/')
          .pop()!
          .replace(/\.(md|json)$/, ''),
      ),
    );
    for (const [path, text] of Object.entries(drawSteelExampleFiles).filter(([p]) => p.endsWith('.md')))
      for (const [, target] of text.matchAll(/\[\[([^\]|#]+)/g))
        expect(names.has(target), `${path}: ${target}`).toBe(true);
  });
});
