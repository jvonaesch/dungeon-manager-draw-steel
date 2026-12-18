// The example campaign of the package (../../example), as the app would copy it: files by path inside the campaign.
// `exhaustive` is needed for the hidden `.dungeon-manager/` folder.
const files = import.meta.glob('../../example/**/*.{json,md}', {
  query: '?raw',
  import: 'default',
  eager: true,
  exhaustive: true,
}) as Record<string, string>;

export const drawSteelExampleFiles: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, text]) => [path.replace('../../example/', ''), text]),
);
