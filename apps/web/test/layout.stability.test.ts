import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { layoutCity } from '../src/engine/layout';
import { arbBuildings, RUNS } from './helpers';

// Feature: cinematic-construction, Property 4: Layout stability
describe('Property 4: Layout stability', () => {
  /** Validates: Requirements 9.4 */
  it('layoutCity is deterministic for the same ordered list', () => {
    fc.assert(
      fc.property(arbBuildings, (list) => {
        const a = layoutCity(list);
        const b = layoutCity(list.map((x) => ({ ...x })));
        expect(b).toEqual(a);
      }),
      RUNS
    );
  });

  /** Validates: Requirements 9.3 */
  it('positions do not depend on health, height, crumble or playback state', () => {
    fc.assert(
      fc.property(
        arbBuildings,
        fc.integer({ min: 0, max: 1_000_000 }),
        (list, salt) => {
          const base = layoutCity(list);
          const noisy = list.map((x, i) => ({
            ...x,
            height: ((salt + i * 7) % 50) / 10 + 0.5,
            health: (['healthy', 'risky', 'collapsed'] as const)[(salt + i) % 3],
            crumble: ((salt * (i + 1)) % 100) / 100,
            built: (salt + i) % 2 === 0
          }));
          const other = layoutCity(noisy);
          expect(other.radius).toBe(base.radius);
          expect(other.placed.map((p) => [p.id, p.x, p.z])).toEqual(base.placed.map((p) => [p.id, p.x, p.z]));
        }
      ),
      RUNS
    );
  });

  /** Validates: Requirements 9.5 */
  it('buildings of the same district sit in one contiguous block', () => {
    fc.assert(
      fc.property(arbBuildings, (list) => {
        const { placed } = layoutCity(list);
        const byDistrict = new Map<string, typeof placed>();
        for (const p of placed) {
          const g = byDistrict.get(p.district) ?? [];
          g.push(p);
          byDistrict.set(p.district, g);
        }
        for (const [district, group] of byDistrict) {
          const minX = Math.min(...group.map((p) => p.x));
          const maxX = Math.max(...group.map((p) => p.x));
          const minZ = Math.min(...group.map((p) => p.z));
          const maxZ = Math.max(...group.map((p) => p.z));
          for (const p of placed) {
            if (p.district === district) continue;
            const inside = p.x >= minX && p.x <= maxX && p.z >= minZ && p.z <= maxZ;
            expect(inside).toBe(false);
          }
        }
      }),
      RUNS
    );
  });
});
