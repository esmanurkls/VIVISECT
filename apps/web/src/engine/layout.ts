/** Pure city layout. No React, Three.js, window or settings. */

export interface LayoutInput {
  id: string;
  district: string;
  width: number;
}

export type Placed<T extends LayoutInput = LayoutInput> = T & { x: number; z: number };

/** Axis-aligned square on the ground. */
export interface Footprint {
  cx: number;
  cz: number;
  half: number;
}

/** CodeBuilding draws a plinth of `width + PLINTH_PAD`. */
export const PLINTH_PAD = 0.35;

const MIN_CELL = 2.0;
const CELL_GAP = 0.15;
const STREET = 1.6;
const MIN_RADIUS = 4;

export function footprintOf(p: { x: number; z: number; width: number }): Footprint {
  return { cx: p.x, cz: p.z, half: (p.width + PLINTH_PAD) / 2 };
}

/** Strict overlap: touching edges do not overlap. */
export function footprintsOverlap(a: Footprint, b: Footprint): boolean {
  return Math.abs(a.cx - b.cx) < a.half + b.half && Math.abs(a.cz - b.cz) < a.half + b.half;
}

function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Districts become blocks separated by streets; blocks wrap into rows.
 * Depends only on id order, district and width, so state changes never move a building.
 */
export function layoutCity<T extends LayoutInput>(items: T[]): { placed: Placed<T>[]; radius: number } {
  if (items.length === 0) return { placed: [], radius: MIN_RADIUS };

  const groups = new Map<string, T[]>();
  for (const b of items) {
    let g = groups.get(b.district);
    if (!g) groups.set(b.district, (g = []));
    g.push(b);
  }
  const blocks = [...groups.entries()]
    .sort((a, b) => b[1].length - a[1].length || cmp(a[0], b[0]))
    .map(([, v]) => v);

  const widest = Math.max(...items.map((b) => b.width + PLINTH_PAD));
  const cell = Math.max(MIN_CELL, widest + CELL_GAP);

  const sized = blocks.map((list) => {
    const cols = Math.ceil(Math.sqrt(list.length));
    const rows = Math.ceil(list.length / cols);
    return { list, cols, rows, w: cols * cell, d: rows * cell };
  });
  const totalArea = sized.reduce((s, b) => s + (b.w + STREET) * (b.d + STREET), 0);
  const maxRowW = Math.max(sized[0].w, Math.sqrt(totalArea) * 1.35);

  const placed: Placed<T>[] = [];
  let cx = 0;
  let cz = 0;
  let rowD = 0;
  for (const b of sized) {
    if (cx > 0 && cx + b.w > maxRowW) {
      cx = 0;
      cz += rowD + STREET;
      rowD = 0;
    }
    b.list.forEach((item, i) => {
      const col = i % b.cols;
      const row = Math.floor(i / b.cols);
      placed.push({ ...item, x: cx + col * cell + cell / 2, z: cz + row * cell + cell / 2 });
    });
    cx += b.w + STREET;
    rowD = Math.max(rowD, b.d);
  }

  const xs = placed.map((p) => p.x);
  const zs = placed.map((p) => p.z);
  const ox = (Math.min(...xs) + Math.max(...xs)) / 2;
  const oz = (Math.min(...zs) + Math.max(...zs)) / 2;
  let radius = MIN_RADIUS;
  for (const p of placed) {
    p.x -= ox;
    p.z -= oz;
    const half = footprintOf(p).half;
    // farthest corner of this footprint from the origin
    radius = Math.max(radius, Math.hypot(Math.abs(p.x) + half, Math.abs(p.z) + half));
  }
  return { placed, radius };
}
