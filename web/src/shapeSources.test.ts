import { describe, expect, it } from 'vitest';

/**
 * The files that may hold drawn shapes. Each names the artist and the licence of what is in it, so a shape typed
 * into any other file is one nobody drew and nobody is credited for.
 */
const SOURCES = [
  './components/badgeParts.ts',
  './components/bannerParts.ts',
  './components/medievalIcons.ts',
  './components/plainSigns.ts',
  './layout/Hills.tsx',
  './pages/map/mapParts.ts',
  './pages/map/markerDrawings.ts',
  './pages/village/scene/buildingParts.ts',
  './pages/village/scene/palisade.ts',
  './pages/village/scene/plantParts.ts',
  './pages/village/scene/rallyShapes.ts',
];
/** The village's paths: plain lines between the buildings' spots, no drawing. */
const NO_DRAWING = ['./pages/village/scene/layouts.ts'];

const files = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.*', '!./**/schema.d.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

describe('drawn shapes', () => {
  it('stand only in the files that name their artist', () => {
    const typed = Object.entries(files)
      .filter(([path]) => !SOURCES.includes(path) && !NO_DRAWING.includes(path))
      .flatMap(([path, text]) => shapesIn(text).map((shape) => `${path}: ${shape}`));
    expect(typed).toEqual([]);
  });

  it.each(SOURCES)('%s has shapes and names a licence', (path) => {
    expect(shapesIn(files[path] ?? '')).not.toEqual([]);
    expect(files[path]).toMatch(/CC BY 3\.0|CC0|MIT/);
  });
});

/**
 * Path data in quotes, except a single straight line (the legend's samples of the map's lines), path data put
 * together in a template (`M${x} 2 V -50`), corners of a polygon and pictures written into the code.
 */
function shapesIn(text: string): string[] {
  const quoted = text.match(/(["'`])M ?[-\d.][MLHVCSQTAZ\d\s.,-]*\1/gi) ?? [];
  return [
    ...quoted.filter((shape) => !/^.M\S+ \S+ H\S+.$/.test(shape)),
    ...(text.match(/`M ?(?:[-\d.][-\d., ]*)?\$\{[^`\n]*/g) ?? []),
    ...(text.match(/<polygon\b|\bpoints="[^"]*"|data:image\/[^"'`)\s]*/g) ?? []),
  ];
}

describe('shapesIn', () => {
  it('finds typed path data and leaves a straight line and words alone', () => {
    expect(shapesIn('<path d="M6 6 L18 18 M18 6 L6 18" />')).toHaveLength(1);
    expect(shapesIn("d: 'M9 18L15 12'")).toHaveLength(1);
    expect(shapesIn('const poles = `M${x} 2 V -50 M${x + 22} 2 V -50`;')).toHaveLength(1);
    expect(shapesIn('<path d={`M4 ${y}Q${x} 2 9 9Z`} />')).toHaveLength(1);
    expect(shapesIn('<polygon points="0,0 4,8 8,0" />')).not.toEqual([]);
    expect(shapesIn("const sign = 'data:image/svg+xml,%3Csvg';")).toHaveLength(1);
    expect(shapesIn('<path d="M1 6 H12" />')).toEqual([]);
    expect(shapesIn("'M 30 min' 'Map'")).toEqual([]);
  });
});
