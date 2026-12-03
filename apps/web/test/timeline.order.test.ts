import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { buildSnippetTimeline } from '../src/engine/timeline';
import { arbRun, RUNS } from './helpers';

// Feature: cinematic-construction, Property 1: Build order equals first-enter order
// Validates: Requirements 4.1, 4.2, 4.3, 4.8
describe('Property 1: Build order equals first-enter order', () => {
  it('function Buildings are created in first-enter order restricted to declared ids, with no duplicates', () => {
    fc.assert(
      fc.property(arbRun, (run) => {
        // Independent oracle.
        const declared = new Set(run.report.functions.map((f) => f.id));
        const seen = new Set<string>();
        const expected: string[] = [];
        for (const ev of run.events) {
          if (ev.k !== 'enter') continue;
          if (!declared.has(ev.id)) continue;
          if (seen.has(ev.id)) continue;
          seen.add(ev.id);
          expected.push(ev.id);
        }

        const tl = buildSnippetTimeline(run);

        const fromSteps = tl.steps
          .filter((s) => s.kind === 'build' && tl.buildings.find((b) => b.id === s.id)?.kind === 'function')
          .map((s) => (s as { id: string }).id);
        const fromBuildings = tl.buildings.filter((b) => b.kind === 'function').map((b) => b.id);

        expect(fromSteps).toEqual(expected);
        expect(fromBuildings).toEqual(expected);
        expect(new Set(fromSteps).size).toBe(fromSteps.length);
      }),
      RUNS
    );
  });
});
