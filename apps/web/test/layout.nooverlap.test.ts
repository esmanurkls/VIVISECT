import fc from 'fast-check';
import { describe, it } from 'vitest';
import { footprintOf, footprintsOverlap, layoutCity } from '../src/engine/layout';
import { RUNS, arbBuildings } from './helpers';

describe('layoutCity footprints', () => {
  // Feature: cinematic-construction, Property 3: No overlapping Footprints
  it('Property 3: No overlapping Footprints', () => {
    // **Validates: Requirements 9.1, 9.2, 9.6**
    fc.assert(
      fc.property(arbBuildings, (buildings) => {
        const { placed, radius } = layoutCity(buildings);
        if (placed.length !== buildings.length) return false;
        if (!Number.isFinite(radius)) return false;

        const prints = placed.map((p) => {
          if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) return null;
          return footprintOf(p);
        });
        if (prints.some((f) => f === null)) return false;
        const fps = prints as NonNullable<(typeof prints)[number]>[];

        // radius contains every footprint corner
        const EPS = 1e-9;
        for (const f of fps) {
          const far = Math.hypot(Math.abs(f.cx) + f.half, Math.abs(f.cz) + f.half);
          if (far > radius + EPS) return false;
        }

        // no pair overlaps
        for (let i = 0; i < fps.length; i++) {
          for (let j = i + 1; j < fps.length; j++) {
            if (footprintsOverlap(fps[i], fps[j])) return false;
          }
        }
        return true;
      }),
      RUNS
    );
  });
});
