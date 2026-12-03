/**
 * Scan order for project files (Requirements 8.1, 8.2).
 * Pure module: no React, Three.js, window or settings.
 */

/** Deterministic UTF-16 code-unit comparison, no locale. */
function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Sorts files by path (code-unit order), then groups them by district in order of
 * first appearance in that sorted list. Inside a district, path order is kept.
 * Returns a new array and does not mutate the input. The result is a permutation
 * of the input in which each district is contiguous.
 */
export function scanOrder<T extends { path: string }>(
  files: readonly T[],
  districtOf: (path: string) => string,
): T[] {
  const sorted = files.slice().sort((a, b) => compareCodeUnits(a.path, b.path));
  const groups = new Map<string, T[]>();
  for (const f of sorted) {
    const d = districtOf(f.path);
    const g = groups.get(d);
    if (g) g.push(f);
    else groups.set(d, [f]);
  }
  const out: T[] = [];
  for (const g of groups.values()) out.push(...g);
  return out;
}
