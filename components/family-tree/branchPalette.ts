export type BranchColor = {
  stroke: string;
  border: string;
  background: string;
  text: string;
};

export type FamilyBranch = {
  familyName: string;
  count: number;
  color: BranchColor;
};

type Oklab = { L: number; a: number; b: number };

type PaletteEntry = BranchColor & {
  hue: number;
  oklab: Oklab;
};

/** Stroke recipes. Shifts keep several readable variants inside each hue family. */
const VARIANTS: { s: number; l: number; hueShift: number }[] = [
  { s: 0.5, l: 0.42, hueShift: 0 },
  { s: 0.64, l: 0.33, hueShift: 8 },
  { s: 0.4, l: 0.48, hueShift: -8 },
  { s: 0.56, l: 0.3, hueShift: 16 },
  { s: 0.36, l: 0.37, hueShift: -16 },
  { s: 0.72, l: 0.4, hueShift: 4 },
];

const HUE_COUNT = 18;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const hp = hue / 60;
  const x = chroma * (1 - Math.abs((hp % 2) - 1));
  let r = 0;
  let g = 0;
  let b = 0;
  if (hp < 1) [r, g, b] = [chroma, x, 0];
  else if (hp < 2) [r, g, b] = [x, chroma, 0];
  else if (hp < 3) [r, g, b] = [0, chroma, x];
  else if (hp < 4) [r, g, b] = [0, x, chroma];
  else if (hp < 5) [r, g, b] = [x, 0, chroma];
  else [r, g, b] = [chroma, 0, x];
  const match = l - chroma / 2;
  return [
    Math.round((r + match) * 255),
    Math.round((g + match) * 255),
    Math.round((b + match) * 255),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const channel = (value: number) =>
    clamp(Math.round(value), 0, 255).toString(16).padStart(2, "0");
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

function hslToHex(h: number, s: number, l: number): string {
  const [r, g, b] = hslToRgb(h, s, l);
  return rgbToHex(r, g, b);
}

function hexToRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function srgbToLinear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function rgbToOklab(r: number, g: number, b: number): Oklab {
  const red = srgbToLinear(r);
  const green = srgbToLinear(g);
  const blue = srgbToLinear(b);
  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

function contrastRatio(a: string, b: string): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function hueDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return Math.min(diff, 360 - diff);
}

function labDistance(a: Oklab, b: Oklab): number {
  return Math.hypot(a.L - b.L, a.a - b.a, a.b - b.b);
}

/** Yellow strokes disappear on the cream canvas, so pull that sector deeper. */
function strokeHsl(h: number, s: number, l: number): { h: number; s: number; l: number } {
  const distance = hueDistance(h, 55);
  if (distance >= 32) return { h, s, l };
  const pull = 1 - distance / 32;
  return {
    h,
    s: Math.min(0.8, s + 0.12 * pull),
    l: Math.max(0.28, l - 0.08 * pull),
  };
}

function readableText(hue: number, saturation: number, background: string): string {
  let lightness = 0.28;
  let text = hslToHex(hue, Math.min(0.5, saturation), lightness);
  while (lightness > 0.16 && contrastRatio(text, background) < 4.5) {
    lightness -= 0.02;
    text = hslToHex(hue, Math.min(0.55, saturation + 0.05), lightness);
  }
  return text;
}

function buildEntry(baseHue: number, variant: (typeof VARIANTS)[number]): PaletteEntry {
  const hue = (baseHue + variant.hueShift + 360) % 360;
  const strokeHslValue = strokeHsl(hue, variant.s, variant.l);
  const stroke = hslToHex(strokeHslValue.h, strokeHslValue.s, strokeHslValue.l);
  const border = hslToHex(
    strokeHslValue.h,
    clamp(strokeHslValue.s * 0.82, 0.28, 0.7),
    clamp(strokeHslValue.l + 0.16, 0.46, 0.68),
  );
  const background = hslToHex(
    strokeHslValue.h,
    clamp(strokeHslValue.s * 0.72, 0.22, 0.55),
    0.92,
  );
  const text = readableText(strokeHslValue.h, strokeHslValue.s, background);
  const [r, g, b] = hexToRgb(stroke);
  return {
    stroke,
    border,
    background,
    text,
    hue: strokeHslValue.h,
    oklab: rgbToOklab(r, g, b),
  };
}

function buildPalette(): PaletteEntry[] {
  const entries: PaletteEntry[] = [];
  for (let step = 0; step < HUE_COUNT; step++) {
    const baseHue = (step * 360) / HUE_COUNT;
    for (const variant of VARIANTS) entries.push(buildEntry(baseHue, variant));
  }
  return entries;
}

const palette = buildPalette();

function toBranch(entry: PaletteEntry): BranchColor {
  return {
    stroke: entry.stroke,
    border: entry.border,
    background: entry.background,
    text: entry.text,
  };
}

export const branchPalette: BranchColor[] = palette.map(toBranch);

function hashFamilyName(familyName: string): number {
  let hash = 0;
  for (let i = 0; i < familyName.length; i++) {
    hash = (hash * 31 + familyName.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * How safely two strokes can sit next to each other.
 * 3 = far hue, 2 = clearly distinct, 1 = different shade, 0 = too close.
 */
function separationRank(hueGap: number, labGap: number, strongHue: number, midHue: number): number {
  if (hueGap >= strongHue && labGap >= 0.1) return 3;
  if (hueGap >= midHue && labGap >= 0.11) return 2;
  if (hueGap >= midHue || (hueGap >= 20 && labGap >= 0.14)) return 1;
  return 0;
}

function betterScore(candidate: number[], current: number[]): boolean {
  for (let i = 0; i < candidate.length; i++) {
    const delta = candidate[i] - current[i];
    if (Math.abs(delta) > 1e-6) return delta > 0;
  }
  return false;
}

function collectIndices(
  names: Iterable<string>,
  assigned: ReadonlyMap<string, number>,
): number[] {
  const indices: number[] = [];
  for (const name of names) {
    const index = assigned.get(name);
    if (index !== undefined) indices.push(index);
  }
  return indices;
}

/**
 * Score a palette slot for one surname.
 * Direct links (spouses, parents, neighboring unions) must separate first.
 * Other families around the same surname then spread out, so each union reads differently.
 */
function scoreIndex(
  index: number,
  directIndices: number[],
  cohortIndices: number[],
  usedIndices: number[],
): number[] {
  const color = palette[index];
  let directRank = 3;
  let minDirectLab = 1;
  if (directIndices.length > 0) {
    directRank = 3;
    minDirectLab = Infinity;
    for (const other of directIndices) {
      const hueGap = hueDistance(color.hue, palette[other].hue);
      const labGap = labDistance(color.oklab, palette[other].oklab);
      directRank = Math.min(directRank, separationRank(hueGap, labGap, 48, 34));
      minDirectLab = Math.min(minDirectLab, labGap);
    }
  }

  let cohortRank = 3;
  let minCohortHue = 180;
  if (cohortIndices.length > 0) {
    minCohortHue = 180;
    for (const other of cohortIndices) {
      const hueGap = hueDistance(color.hue, palette[other].hue);
      const labGap = labDistance(color.oklab, palette[other].oklab);
      cohortRank = Math.min(cohortRank, separationRank(hueGap, labGap, 28, 16));
      minCohortHue = Math.min(minCohortHue, hueGap);
    }
  }

  let minUsedHue = 180;
  if (usedIndices.length > 0) {
    minUsedHue = 180;
    for (const other of usedIndices) {
      if (other === index) continue;
      minUsedHue = Math.min(minUsedHue, hueDistance(color.hue, palette[other].hue));
    }
  }

  return [directRank, cohortRank, minCohortHue, minDirectLab, minUsedHue];
}

function cohortNames(
  familyName: string,
  adjacency: ReadonlyMap<string, ReadonlySet<string>>,
): string[] {
  const direct = adjacency.get(familyName);
  if (!direct) return [];
  const seen = new Set<string>();
  const names: string[] = [];
  for (const neighbor of direct) {
    const around = adjacency.get(neighbor);
    if (!around) continue;
    for (const other of around) {
      if (other === familyName || direct.has(other) || seen.has(other)) continue;
      seen.add(other);
      names.push(other);
    }
  }
  return names;
}

function scoreFamily(
  familyName: string,
  index: number,
  assigned: ReadonlyMap<string, number>,
  adjacency: ReadonlyMap<string, ReadonlySet<string>>,
): number[] {
  const direct = adjacency.get(familyName) ?? new Set<string>();
  return scoreIndex(
    index,
    collectIndices(direct, assigned),
    collectIndices(cohortNames(familyName, adjacency), assigned),
    [...assigned.values()],
  );
}

function pickIndex(
  familyName: string,
  assigned: ReadonlyMap<string, number>,
  used: ReadonlySet<number>,
  adjacency: ReadonlyMap<string, ReadonlySet<string>>,
): number {
  let bestIndex = -1;
  let bestScore: number[] | null = null;

  const consider = (index: number) => {
    const score = scoreFamily(familyName, index, assigned, adjacency);
    if (bestScore === null || betterScore(score, bestScore)) {
      bestScore = score;
      bestIndex = index;
    }
  };

  for (let index = 0; index < palette.length; index++) {
    if (!used.has(index)) consider(index);
  }
  if (bestIndex >= 0) return bestIndex;

  for (let index = 0; index < palette.length; index++) consider(index);
  return bestIndex;
}

/**
 * Give every surname its own color, keeping families that touch in the tree
 * on distant hues. Linked names (a marriage, a parent and child, neighboring
 * unions) never share a look; other unions around the same surname spread out
 * across the remaining variants.
 */
export function assignDistinctFamilyColors(
  families: { familyName: string; count: number }[],
  adjacency: ReadonlyMap<string, ReadonlySet<string>> = new Map(),
): Map<string, BranchColor> {
  const counts = new Map(families.map((family) => [family.familyName, family.count]));
  const assigned = new Map<string, number>();
  const used = new Set<number>();
  const remaining = new Set(counts.keys());

  while (remaining.size > 0) {
    let pick = "";
    let bestSaturation = -1;
    let bestDegree = -1;
    let bestCount = -1;

    for (const name of remaining) {
      const neighbors = adjacency.get(name);
      let saturation = 0;
      if (neighbors) {
        for (const neighbor of neighbors) {
          if (assigned.has(neighbor)) saturation++;
        }
      }
      const degree = neighbors?.size ?? 0;
      const count = counts.get(name) ?? 0;
      const prefer =
        saturation > bestSaturation ||
        (saturation === bestSaturation && degree > bestDegree) ||
        (saturation === bestSaturation && degree === bestDegree && count > bestCount) ||
        (saturation === bestSaturation &&
          degree === bestDegree &&
          count === bestCount &&
          (pick === "" || name.localeCompare(pick) < 0));
      if (!prefer) continue;
      pick = name;
      bestSaturation = saturation;
      bestDegree = degree;
      bestCount = count;
    }

    remaining.delete(pick);
    const index = pickIndex(pick, assigned, used, adjacency);
    assigned.set(pick, index);
    used.add(index);
  }

  const namesByDegree = [...counts.keys()].sort((a, b) => {
    const degreeDelta = (adjacency.get(b)?.size ?? 0) - (adjacency.get(a)?.size ?? 0);
    if (degreeDelta !== 0) return degreeDelta;
    return (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || a.localeCompare(b);
  });

  for (let pass = 0; pass < 12; pass++) {
    let improved = false;
    for (const name of namesByDegree) {
      const current = assigned.get(name);
      if (current === undefined) continue;
      used.delete(current);
      assigned.delete(name);
      const next = pickIndex(name, assigned, used, adjacency);
      assigned.set(name, next);
      used.add(next);
      if (next !== current) improved = true;
    }
    if (!improved) break;
  }

  const result = new Map<string, BranchColor>();
  for (const [name, index] of assigned) result.set(name, toBranch(palette[index]));
  return result;
}

export function colorForFamilyName(familyName: string): BranchColor {
  return branchPalette[hashFamilyName(familyName) % branchPalette.length];
}
