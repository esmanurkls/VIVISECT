import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { RUNS, arbBuildings, arbReports, arbRun } from './helpers';

describe('test runner smoke', () => {
  it('executes in Node without a DOM and generates values', () => {
    expect(typeof window).toBe('undefined');
    fc.assert(
      fc.property(arbRun, arbReports, arbBuildings, (run, reports, buildings) => {
        return run.executed.length <= run.events.length && Array.isArray(reports) && buildings.length >= 1;
      }),
      RUNS
    );
  });
});
