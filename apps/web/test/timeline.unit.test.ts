import { describe, expect, it } from 'vitest';
import type { FileReport, Finding, FnReport } from '../src/engine/analyze';
import type { Outcome, SnippetRun, TraceEvent } from '../src/engine/run';
import {
  TOP_ID,
  buildScanTimeline,
  buildSnippetTimeline,
  classifyEvents,
  nextLastCollapsed,
  resolveHealedId
} from '../src/engine/timeline';

const fn = (id: string): FnReport => ({ id, name: id, line: 1, endLine: 5, loc: 5, complexity: 2, isAsync: false });
const finding = (severity: Finding['severity'], fnId: string | null): Finding => ({
  rule: 'r',
  severity,
  params: {},
  line: 1,
  fnId
});
const ev = (k: TraceEvent['k'], id: string, t = 0): TraceEvent => ({ t, k, id });

function mkRun(o: {
  fns: string[];
  events?: TraceEvent[];
  outcome?: Outcome;
  failureId?: string | null;
  findings?: Finding[];
}): SnippetRun {
  const outcome = o.outcome ?? 'ok';
  const events = (o.events ?? []).map((e, i) => ({ ...e, t: i }));
  return {
    report: { path: 'snippet.ts', loc: 10, functions: o.fns.map(fn), findings: o.findings ?? [] },
    outcome,
    failure:
      outcome === 'ok' || outcome === 'syntax'
        ? null
        : { kind: outcome, error: { name: 'Error', message: 'boom', line: 3 }, id: o.failureId ?? null, stack: [] },
    events,
    logs: [],
    durationMs: 1,
    executed: []
  };
}

const kinds = (steps: { kind: string; id?: string }[]) => steps.map((s) => `${s.kind}:${s.id ?? ''}`);

describe('classifyEvents', () => {
  it('ignores only enter events whose id is not declared', () => {
    const events = [ev('enter', 'a'), ev('enter', 'x'), ev('throw', 'x'), ev('exit', 'x'), ev('exit', 'a')];
    expect(classifyEvents(events, new Set(['a']))).toEqual([false, true, false, false, false]);
  });

  it('returns an empty list for no events', () => {
    expect(classifyEvents([], new Set(['a']))).toEqual([]);
  });
});

describe('buildSnippetTimeline', () => {
  it('builds a single top-level building for an ok run with an empty trace (4.9)', () => {
    const tl = buildSnippetTimeline(mkRun({ fns: ['a'] }));
    expect(kinds(tl.steps)).toEqual([`build:${TOP_ID}`]);
    expect(tl.buildings.map((b) => b.id)).toEqual([TOP_ID]);
    expect(tl.buildings[0].kind).toBe('top');
    expect(tl.failingId).toBeNull();
    expect(tl.ending).toBe('ok');
  });

  it('constructs the top-level building at the failure when it is outside any function (4.10)', () => {
    const run = mkRun({
      fns: ['a'],
      events: [ev('enter', 'a'), ev('exit', 'a')],
      outcome: 'error',
      failureId: null
    });
    const tl = buildSnippetTimeline(run);
    expect(kinds(tl.steps)).toEqual(['build:a', `build:${TOP_ID}`, `collapse:${TOP_ID}`]);
    expect(tl.failingId).toBe(TOP_ID);
    expect(tl.buildings.find((b) => b.id === TOP_ID)?.failing).toBe(true);
    expect(tl.ending).toBe('fail');
  });

  it('builds the top-level building and collapses it at once on syntax (5.8)', () => {
    const tl = buildSnippetTimeline(mkRun({ fns: [], outcome: 'syntax' }));
    expect(kinds(tl.steps)).toEqual([`build:${TOP_ID}`, `collapse:${TOP_ID}`]);
    expect(tl.failingId).toBe(TOP_ID);
    expect(tl.ending).toBe('fail');
  });

  it('creates no building for a declared function that never runs (4.4)', () => {
    const run = mkRun({ fns: ['a', 'unused'], events: [ev('enter', 'a'), ev('exit', 'a')] });
    const tl = buildSnippetTimeline(run);
    expect(tl.buildings.map((b) => b.id)).toEqual(['a']);
    expect(kinds(tl.steps)).toEqual(['build:a']);
  });

  it('ignores enter events of undeclared ids and creates each building once', () => {
    const run = mkRun({
      fns: ['a', 'b'],
      events: [ev('enter', 'a'), ev('enter', 'zzz'), ev('enter', 'b'), ev('enter', 'a')]
    });
    const tl = buildSnippetTimeline(run);
    expect(kinds(tl.steps)).toEqual(['build:a', 'build:b']);
    expect(tl.ignored).toEqual([false, true, false, false]);
  });

  it('marks the failing building as interrupted and drops later builds', () => {
    const run = mkRun({
      fns: ['a', 'b', 'c'],
      events: [ev('enter', 'a'), ev('enter', 'b'), ev('throw', 'b'), ev('enter', 'c')],
      outcome: 'error',
      failureId: 'b'
    });
    const tl = buildSnippetTimeline(run);
    expect(kinds(tl.steps)).toEqual(['build:a', 'build:b', 'collapse:b']);
    const b = tl.steps[1];
    expect(b.kind === 'build' && b.interruptedBy).toBe('collapse');
    const a = tl.steps[0];
    expect(a.kind === 'build' && a.interruptedBy).toBeUndefined();
    expect(tl.buildings.map((x) => x.id)).toEqual(['a', 'b']);
  });

  it('does not mark an already finished failing building as interrupted', () => {
    const run = mkRun({
      fns: ['a', 'b'],
      events: [ev('enter', 'a'), ev('enter', 'b'), ev('exit', 'b'), ev('throw', 'a')],
      outcome: 'error',
      failureId: 'a'
    });
    const tl = buildSnippetTimeline(run);
    expect(kinds(tl.steps)).toEqual(['build:a', 'build:b', 'collapse:a']);
    const a = tl.steps[0];
    expect(a.kind === 'build' && a.interruptedBy).toBeUndefined();
  });

  it('prefers opts.failingId over failure.id when it was created', () => {
    const run = mkRun({
      fns: ['a', 'b'],
      events: [ev('enter', 'a'), ev('enter', 'b'), ev('throw', 'a'), ev('throw', 'b')],
      outcome: 'error',
      failureId: 'a'
    });
    expect(buildSnippetTimeline(run, { failingId: 'b' }).failingId).toBe('b');
  });

  it('keeps all builds and collapses last when an early throw was caught and the run hangs', () => {
    const run = mkRun({
      fns: ['a', 'b', 'c'],
      events: [ev('enter', 'a'), ev('throw', 'a'), ev('enter', 'b'), ev('enter', 'c')],
      outcome: 'hang',
      failureId: null
    });
    const tl = buildSnippetTimeline(run);
    expect(tl.steps.filter((s) => s.kind === 'build').map((s) => (s as { id: string }).id)).toEqual(['a', 'b', 'c', TOP_ID]);
    const last = tl.steps[tl.steps.length - 1];
    expect(last.kind).toBe('collapse');
    expect(last.kind === 'collapse' && last.eventIndex).toBeNull();
    expect(tl.steps.filter((s) => s.kind === 'collapse')).toHaveLength(1);
    // a, b, c all exist as buildings
    expect(tl.buildings.map((b) => b.id)).toEqual(['a', 'b', 'c', TOP_ID]);
  });

  it('collapses at the failing function throw, not at an earlier caught throw of another function', () => {
    const run = mkRun({
      fns: ['a', 'b', 'c'],
      events: [
        ev('enter', 'a'),
        ev('throw', 'a'),
        ev('enter', 'b'),
        ev('exit', 'b'),
        ev('enter', 'c'),
        ev('throw', 'c')
      ],
      outcome: 'error',
      failureId: 'c'
    });
    const tl = buildSnippetTimeline(run);
    expect(kinds(tl.steps)).toEqual(['build:a', 'build:b', 'build:c', 'collapse:c']);
    const collapse = tl.steps[3];
    expect(collapse.kind === 'collapse' && collapse.eventIndex).toBe(5);
  });

  it('falls back to the top-level building when the failing id was never entered', () => {
    const run = mkRun({ fns: ['a', 'b'], events: [ev('enter', 'a')], outcome: 'error', failureId: 'b' });
    expect(buildSnippetTimeline(run).failingId).toBe(TOP_ID);
  });
});

describe('resolveHealedId', () => {
  const base = {
    fixed: true,
    outcome: 'ok' as Outcome,
    previousCollapsedId: 'a' as string | null,
    createdIds: ['a', 'b'],
    worstOf: () => null as 'error' | 'warning' | 'info' | null
  };

  it('returns the previous id for a fixed ok run that creates it (11.8)', () => {
    expect(resolveHealedId(base)).toBe('a');
  });
  it('returns null with no previous id (11.10)', () => {
    expect(resolveHealedId({ ...base, previousCollapsedId: null })).toBeNull();
  });
  it('returns null when fixed is false', () => {
    expect(resolveHealedId({ ...base, fixed: false })).toBeNull();
  });
  it('returns null when the outcome is error (11.11)', () => {
    expect(resolveHealedId({ ...base, outcome: 'error' })).toBeNull();
  });
  it('returns null when the id is not created by the new run (11.14)', () => {
    expect(resolveHealedId({ ...base, createdIds: ['b'] })).toBeNull();
  });
  it('returns null when the building worst severity is error', () => {
    expect(resolveHealedId({ ...base, worstOf: () => 'error' })).toBeNull();
  });
  it('still heals when the worst severity is a warning', () => {
    expect(resolveHealedId({ ...base, worstOf: () => 'warning' })).toBe('a');
  });

  it('marks the spec and the build step in a fixed ok snippet timeline', () => {
    const run = mkRun({ fns: ['a', 'b'], events: [ev('enter', 'a'), ev('enter', 'b')] });
    const tl = buildSnippetTimeline(run, { fixed: true, previousCollapsedId: 'a' });
    expect(tl.healedId).toBe('a');
    expect(tl.buildings.map((b) => b.healed)).toEqual([true, false]);
    const step = tl.steps[0];
    expect(step.kind === 'build' && step.healed).toBe(true);
  });

  it('never heals when the fixed function is renamed away', () => {
    const run = mkRun({ fns: ['a2'], events: [ev('enter', 'a2')] });
    const tl = buildSnippetTimeline(run, { fixed: true, previousCollapsedId: 'a' });
    expect(tl.healedId).toBeNull();
    expect(tl.buildings.every((b) => !b.healed)).toBe(true);
    expect(tl.ending).toBe('ok');
  });

  it('does not heal a building that carries an error finding', () => {
    const run = mkRun({
      fns: ['a'],
      events: [ev('enter', 'a')],
      findings: [finding('error', 'a')]
    });
    expect(buildSnippetTimeline(run, { fixed: true, previousCollapsedId: 'a' }).healedId).toBeNull();
  });
});

describe('nextLastCollapsed lifecycle (D14)', () => {
  it('stores the collapsed id', () => {
    expect(nextLastCollapsed(null, { kind: 'collapsed', id: 'a' })).toEqual({ next: 'a', snapshot: null });
  });

  it('an apply-fix run start snapshots the id and clears the ref', () => {
    expect(nextLastCollapsed('a', { kind: 'runStart', applyFix: true })).toEqual({ next: null, snapshot: 'a' });
  });

  it('a non-fix run start clears the ref and snapshots nothing', () => {
    expect(nextLastCollapsed('a', { kind: 'runStart', applyFix: false })).toEqual({ next: null, snapshot: null });
  });

  it('a later fix cannot heal a building from an older run', () => {
    let ref: string | null = null;
    ref = nextLastCollapsed(ref, { kind: 'collapsed', id: 'a' }).next; // run 1 collapses a
    ref = nextLastCollapsed(ref, { kind: 'runStart', applyFix: false }).next; // run 2 (paste), ok
    const r = nextLastCollapsed(ref, { kind: 'runStart', applyFix: true }); // run 3 apply fix
    expect(r.snapshot).toBeNull();
  });

  it('collapse then apply fix then a new collapse sets the ref again', () => {
    let ref: string | null = null;
    ref = nextLastCollapsed(ref, { kind: 'collapsed', id: 'a' }).next;
    const fix = nextLastCollapsed(ref, { kind: 'runStart', applyFix: true });
    expect(fix.snapshot).toBe('a');
    expect(fix.next).toBeNull();
    expect(nextLastCollapsed(fix.next, { kind: 'collapsed', id: 'b' }).next).toBe('b');
  });
});

describe('buildScanTimeline', () => {
  const districtOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '.');
  const file = (path: string, severities: Finding['severity'][] = []): FileReport => ({
    path,
    loc: 20,
    functions: [fn('f')],
    findings: severities.map((s) => finding(s, 'f'))
  });

  it('keeps building later files after a file collapses (8.3, D6)', () => {
    const tl = buildScanTimeline([file('src/a.ts', ['error']), file('src/b.ts'), file('src/c.ts', ['warning'])], districtOf);
    expect(kinds(tl.steps)).toEqual([
      'hop:',
      'build:src/a.ts',
      'collapse:src/a.ts',
      'build:src/b.ts',
      'build:src/c.ts'
    ]);
    expect(tl.buildings.map((b) => b.failing)).toEqual([true, false, false]);
    expect(tl.buildings[2].worst).toBe('warning');
    expect(tl.failingId).toBe('src/a.ts');
    expect(tl.ending).toBe('fail');
    expect(tl.healedId).toBeNull();
  });

  it('emits one hop before each district', () => {
    const tl = buildScanTimeline([file('b/x.ts'), file('a/y.ts'), file('b/z.ts'), file('a/w.ts')], districtOf);
    const hops = tl.steps.filter((s) => s.kind === 'hop').map((s) => (s as { district: string }).district);
    expect(hops).toHaveLength(2);
    expect(new Set(hops)).toEqual(new Set(['a', 'b']));
    // each hop is immediately followed by builds of that district only
    let current: string | null = null;
    for (const s of tl.steps) {
      if (s.kind === 'hop') current = s.district;
      else if (s.kind === 'build') expect(s.district).toBe(current);
    }
    expect(tl.steps[0].kind).toBe('hop');
  });

  it('ends ok with no collapses when no file has an error finding (D17)', () => {
    const tl = buildScanTimeline([file('a.ts', ['info']), file('b.ts')], districtOf);
    expect(tl.steps.some((s) => s.kind === 'collapse')).toBe(false);
    expect(tl.ending).toBe('ok');
    expect(tl.failingId).toBeNull();
  });
});
