import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { buildSnippetTimeline } from '../src/engine/timeline';
import { buildSchedule, sceneAt } from '../src/engine/schedule';
import { arbRun, RUNS } from './helpers';

// Feature: cinematic-construction, Property 9: Collapse timing
// **Validates: Requirements 5.1, 5.2, 5.3, 5.5, 5.8**
describe('Property 9: Collapse timing', () => {
  it('no build starts after the failing collapse starts, and the failing building never advances its stage', () => {
    fc.assert(
      fc.property(
        arbRun.filter((r) => r.outcome !== 'ok'),
        fc.boolean(),
        (run, reducedMotion) => {
          const tl = buildSnippetTimeline(run, { failingId: run.failure?.id ?? null });
          const sched = buildSchedule(tl, { reducedMotion });

          const collapse = sched.entries.find((e) => e.step.kind === 'collapse');
          expect(collapse).toBeDefined();
          if (!collapse || collapse.step.kind !== 'collapse') return;
          const failingId = collapse.step.id;
          const cStart = collapse.startMs;

          // 5.3: no build entry starts after the collapse started.
          for (const e of sched.entries) {
            if (e.step.kind === 'build') expect(e.startMs).toBeLessThanOrEqual(cStart);
          }

          const opts = { reducedMotion };
          const atStart = sceneAt(sched, tl, cStart, opts);
          expect(atStart.collapseStarted).toBe(true);
          const failAtStart = atStart.buildings.get(failingId)!;
          expect(['collapsing', 'collapsed']).toContain(failAtStart.status);

          const times = [
            cStart,
            cStart + collapse.durMs * 0.25,
            cStart + collapse.durMs * 0.5,
            cStart + collapse.durMs,
            sched.totalMs - sched.intro.totalMs,
            sched.totalMs + 1000
          ].filter((t) => t >= cStart);

          const unbuiltAtStart = [...atStart.buildings].filter(([, v]) => v.status === 'unbuilt').map(([id]) => id);

          for (const t of times) {
            const s = sceneAt(sched, tl, t, opts);
            const f = s.buildings.get(failingId)!;
            // 5.1, 5.2: stage never moves on after the collapse started.
            expect(f.stage).toBe(failAtStart.stage);
            expect(['collapsing', 'collapsed']).toContain(f.status);
            // 5.3: buildings not yet created stay uncreated.
            for (const id of unbuiltAtStart) expect(s.buildings.get(id)!.status).toBe('unbuilt');
          }
        }
      ),
      RUNS
    );
  });
});
