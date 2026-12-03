import fc from 'fast-check';
import type { FileReport, FnReport, Finding } from '../src/engine/analyze';
import type { Outcome, RunFailure, SnippetRun, TraceEvent } from '../src/engine/run';

/** Shared fast-check settings: every property test runs 100 times. */
export const RUNS = { numRuns: 100 };

/** Local structural twin of `LayoutInput` (engine/layout.ts does not exist yet). */
export interface BuildingInput {
  id: string;
  district: string;
  width: number;
}

const ALL_OUTCOMES: Outcome[] = ['ok', 'error', 'loop', 'assert', 'hang', 'unresponsive', 'syntax'];

const arbFnId = fc.stringMatching(/^[a-zA-Z_][a-zA-Z0-9_]{0,8}$/);
const arbForeignId = fc.stringMatching(/^__ext_[a-z0-9]{1,6}$/);

const arbFinding = (fnIds: string[]): fc.Arbitrary<Finding> =>
  fc.record({
    rule: fc.constantFrom('null-deref', 'infinite-loop', 'await-race', 'recursion', 'unused'),
    severity: fc.constantFrom('error' as const, 'warning' as const, 'info' as const),
    params: fc.dictionary(fc.stringMatching(/^[a-z]{1,5}$/), fc.string({ maxLength: 8 }), { maxKeys: 3 }),
    line: fc.integer({ min: 1, max: 200 }),
    fnId: fnIds.length ? fc.option(fc.constantFrom(...fnIds), { nil: null }) : fc.constant(null)
  });

const arbFnReport = (id: string): fc.Arbitrary<FnReport> =>
  fc
    .record({
      line: fc.integer({ min: 1, max: 200 }),
      span: fc.integer({ min: 0, max: 50 }),
      complexity: fc.integer({ min: 1, max: 30 }),
      isAsync: fc.boolean()
    })
    .map(({ line, span, complexity, isAsync }) => ({
      id,
      name: id,
      line,
      endLine: line + span,
      loc: span + 1,
      complexity,
      isAsync
    }));

const arbFileReport = (path: string, ids: string[]): fc.Arbitrary<FileReport> =>
  fc
    .record({
      loc: fc.integer({ min: 0, max: 2000 }),
      functions: fc.tuple(...ids.map(arbFnReport)),
      findings: fc.array(arbFinding(ids), { maxLength: 4 })
    })
    .map((r) => ({ path, ...r, functions: r.functions as FnReport[] }));

const arbEvent = (ids: string[]): fc.Arbitrary<Omit<TraceEvent, 't'>> =>
  fc.record({
    k: fc.constantFrom('enter' as const, 'exit' as const, 'throw' as const),
    id: ids.length ? fc.oneof({ weight: 4, arbitrary: fc.constantFrom(...ids) }, { weight: 1, arbitrary: arbForeignId }) : arbForeignId
  });

/**
 * A SnippetRun with declared functions, trace events (some with ids that are
 * NOT declared), every outcome, and a `failure.id` that may or may not be declared.
 */
export const arbRun: fc.Arbitrary<SnippetRun> = fc
  .uniqueArray(arbFnId, { minLength: 0, maxLength: 6 })
  .chain((declared) =>
    fc
      .record({
        report: arbFileReport('snippet.ts', declared),
        outcome: fc.constantFrom(...ALL_OUTCOMES),
        events: fc.array(arbEvent(declared), { maxLength: 30 }),
        failureId: fc.oneof(
          fc.constant<string | null>(null),
          declared.length ? fc.constantFrom(...declared) : fc.constant<string | null>(null),
          arbForeignId
        ),
        failureLine: fc.option(fc.integer({ min: 1, max: 200 }), { nil: null }),
        stack: fc.array(arbFnId, { maxLength: 3 }),
        logs: fc.array(fc.string({ maxLength: 12 }), { maxLength: 3 }),
        durationMs: fc.integer({ min: 0, max: 7000 })
      })
      .map(({ report, outcome, events, failureId, failureLine, stack, logs, durationMs }): SnippetRun => {
        // Real instrumentation cannot throw inside a function before it entered: drop such events.
        const entered = new Set<string>();
        const realistic = events.filter((e) => {
          if (e.k === 'enter') entered.add(e.id);
          return e.k !== 'throw' || entered.has(e.id);
        });
        const traced: TraceEvent[] = realistic.map((e, i) => ({ t: i, ...e }));
        const failure: RunFailure | null =
          outcome === 'ok'
            ? null
            : {
                kind: outcome,
                error: { name: 'Error', message: 'boom', line: failureLine },
                id: failureId,
                stack
              };
        const executed: string[] = [];
        for (const ev of traced) if (ev.k === 'enter' && !executed.includes(ev.id)) executed.push(ev.id);
        return {
          report: outcome === 'syntax' ? { ...report, parseError: 'Unexpected token' } : report,
          outcome,
          failure,
          events: outcome === 'syntax' ? [] : traced,
          logs,
          durationMs,
          executed: outcome === 'syntax' ? [] : executed
        };
      })
  );

/** Unique, non-empty file paths. */
export const arbPaths: fc.Arbitrary<string[]> = fc.uniqueArray(
  fc
    .array(fc.stringMatching(/^[a-zA-Z0-9_.-]{1,8}$/), { minLength: 1, maxLength: 4 })
    .map((segs) => segs.join('/')),
  { minLength: 0, maxLength: 40 }
);

/** Project file lists: one FileReport per unique path. */
export const arbReports: fc.Arbitrary<FileReport[]> = arbPaths.chain((paths) =>
  paths.length === 0
    ? fc.constant<FileReport[]>([])
    : fc.tuple(...paths.map((p) => arbFileReport(p, ['main', 'helper'].slice(0, 1 + (p.length % 2))))) as fc.Arbitrary<FileReport[]>
);

/** Layout input: 1 to 300 buildings with unique ids and arbitrary finite widths. */
export const arbBuildings: fc.Arbitrary<BuildingInput[]> = fc
  .uniqueArray(fc.tuple(fc.stringMatching(/^[a-z0-9]{1,6}$/), fc.constantFrom('core', 'api', 'ui', 'lib', 'misc'), fc.double({ min: 0.1, max: 20, noNaN: true, noDefaultInfinity: true })), {
    minLength: 1,
    maxLength: 300,
    selector: ([id]) => id
  })
  .map((rows) => rows.map(([id, district, width]) => ({ id, district, width })));
