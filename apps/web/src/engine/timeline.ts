import type { SnippetRun, TraceEvent } from './run';
import type { FileReport } from './analyze';
import { scanOrder } from './scanOrder';

/** Pure module: no React, Three.js, window or settings. */

export const TOP_ID = '__top'; // same id CodeStudio uses today

export type BuildingKind = 'function' | 'top' | 'file';

/** Everything the layout and the scene need to know about one building. Independent of playback. */
export interface BuildingSpec {
  id: string;
  kind: BuildingKind;
  /** Function or file name. null for the top-level building (label comes from t('lab.topLevel')). */
  label: string | null;
  /** 'snippet' for runs, districtOf(path) for scans. */
  district: string;
  width: number;
  height: number;
  /** Failing_Building. */
  failing: boolean;
  /** Worst severity of its findings: drives risky vs healthy once built. */
  worst: 'error' | 'warning' | 'info' | null;
  /** true only for the rebuilt Previous_Collapsed_Building of an Apply_Fix_Run with outcome ok. */
  healed: boolean;
}

export type Step =
  | { kind: 'build'; id: string; eventIndex: number | null; district: string; interruptedBy?: string; healed?: true }
  | { kind: 'collapse'; id: string; eventIndex: number | null }
  | { kind: 'hop'; district: string }; // scans only: the pumpkin flies to a district

export interface Timeline {
  mode: 'snippet' | 'scan';
  /** Every building the run will ever create, in creation order. Layout input. */
  buildings: BuildingSpec[];
  steps: Step[];
  /** Per input event: true if the event is an Ignored_Event. Snippets only. */
  ignored: boolean[];
  failingId: string | null;
  /** Id of the building shown in the Healed_State, or null. Always null for scans. */
  healedId: string | null;
  /** Outcome class used for the ending: 'ok' plays the healed ending. */
  ending: 'ok' | 'fail';
}

/**
 * true = Ignored_Event. An `enter` event is ignored when its id is not a declared function id.
 * Non-enter events are never ignored. Depends only on the event list and the id set.
 */
export function classifyEvents(events: TraceEvent[], functionIds: ReadonlySet<string>): boolean[] {
  return events.map((e) => e.k === 'enter' && !functionIds.has(e.id));
}

type Worst = 'error' | 'warning' | 'info' | null;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface SnippetTimelineOpts {
  /** Failing building chosen by the caller (CodeStudio passes autopsy.buildingId). */
  failingId?: string | null;
  /** true when the run was started by "Apply fix" on a sample. Default false. */
  fixed?: boolean;
  /** Snapshot of lastCollapsedRef taken for this run (D14). Default null. */
  previousCollapsedId?: string | null;
}

/**
 * D15. Pure: depends on no source text and no playback position.
 * Returns the id only for a fixed run with outcome 'ok' whose previous collapsed building
 * is created again by this run and has no error finding.
 */
export function resolveHealedId(a: {
  fixed: boolean;
  outcome: SnippetRun['outcome'];
  previousCollapsedId: string | null;
  createdIds: readonly string[];
  worstOf: (id: string) => Worst;
}): string | null {
  if (!a.fixed || a.outcome !== 'ok' || a.previousCollapsedId === null) return null;
  if (!a.createdIds.includes(a.previousCollapsedId)) return null;
  if (a.worstOf(a.previousCollapsedId) === 'error') return null;
  return a.previousCollapsedId;
}

function worstOfFindings(findings: SnippetRun['report']['findings'], fnId: string | null): Worst {
  let worst: Worst = null;
  for (const f of findings) {
    if (f.fnId !== fnId) continue;
    if (f.severity === 'error') return 'error';
    if (f.severity === 'warning') worst = 'warning';
    else if (worst === null) worst = 'info';
  }
  return worst;
}

/** Snippet timeline (Requirements 4, 5, 11.1). Derived only from run.events, run.failure, run.report and run.outcome. */
export function buildSnippetTimeline(run: SnippetRun, opts: SnippetTimelineOpts = {}): Timeline {
  const fnById = new Map(run.report.functions.map((f) => [f.id, f]));
  const ids = new Set(fnById.keys());
  const ignored = classifyEvents(run.events, ids);

  // First-enter order restricted to declared ids.
  const builds: { id: string; eventIndex: number }[] = [];
  const seen = new Set<string>();
  run.events.forEach((e, i) => {
    if (e.k !== 'enter' || ignored[i] || seen.has(e.id)) return;
    seen.add(e.id);
    builds.push({ id: e.id, eventIndex: i });
  });

  const failed = run.outcome !== 'ok';
  let failingId: string | null = null;
  let collapseIdx: number | null = null; // null = after the last event
  if (failed) {
    const candidate = opts.failingId ?? run.failure?.id ?? null;
    failingId = candidate !== null && seen.has(candidate) ? candidate : TOP_ID;
    // Only a throw of the failing function itself, after its first enter, can place the collapse.
    // Throws of other functions may be caught later, so they never move it.
    if (failingId !== TOP_ID) {
      const enterAt = builds.find((b) => b.id === failingId)!.eventIndex;
      const throwAt = run.events.findIndex((e, i) => i > enterAt && e.k === 'throw' && e.id === failingId);
      collapseIdx = throwAt >= 0 ? throwAt : null;
    }
  }

  // Truncate builds after the collapse position (Requirement 5.3).
  const kept = collapseIdx === null ? builds : builds.filter((b) => b.eventIndex <= collapseIdx!);

  const steps: Step[] = kept.map((b) => ({ kind: 'build', id: b.id, eventIndex: b.eventIndex, district: 'snippet' }));
  if (failingId === TOP_ID) {
    steps.push({ kind: 'build', id: TOP_ID, eventIndex: collapseIdx, district: 'snippet' });
  } else if (!failed && steps.length === 0) {
    steps.push({ kind: 'build', id: TOP_ID, eventIndex: null, district: 'snippet' });
  }
  if (failingId !== null) {
    // Interrupt rule (D5): the failing building was the last one being built.
    const last = steps[steps.length - 1];
    if (last && last.kind === 'build' && last.id === failingId) last.interruptedBy = 'collapse';
    steps.push({ kind: 'collapse', id: failingId, eventIndex: collapseIdx });
  }

  const createdIds = steps.filter((s) => s.kind === 'build').map((s) => (s as { id: string }).id);
  const worstOf = (id: string): Worst => worstOfFindings(run.report.findings, id === TOP_ID ? null : id);
  const healedId = resolveHealedId({
    fixed: opts.fixed ?? false,
    outcome: run.outcome,
    previousCollapsedId: opts.previousCollapsedId ?? null,
    createdIds,
    worstOf
  });

  const buildings: BuildingSpec[] = createdIds.map((id) => {
    const f = fnById.get(id);
    const isTop = id === TOP_ID;
    return {
      id,
      kind: isTop ? 'top' : 'function',
      label: isTop ? null : (f?.name ?? id),
      district: 'snippet',
      width: f ? clamp(0.85 + f.complexity * 0.06, 0.85, 1.45) : 1.1,
      height: f ? clamp(0.9 + Math.log2(f.loc + 1) * 0.6, 1, 4.4) : 1.4,
      failing: id === failingId,
      worst: worstOf(id),
      healed: id === healedId
    };
  });
  if (healedId !== null) {
    for (const s of steps) if (s.kind === 'build' && s.id === healedId) s.healed = true;
  }

  return {
    mode: 'snippet',
    buildings,
    steps,
    ignored,
    failingId,
    healedId,
    ending: run.outcome === 'ok' ? 'ok' : 'fail'
  };
}

/**
 * Scan timeline (Requirements 8.1-8.5, 5.14, 5.15, 11.1; D6, D17).
 * Derived only from the file reports. Per district: one `hop` step, then one `build` step per file.
 * A file with an `error` finding is failing and collapses right after its build; later files are still built.
 */
export function buildScanTimeline(reports: FileReport[], districtOf: (p: string) => string): Timeline {
  const ordered = scanOrder(reports, districtOf);
  const buildings: BuildingSpec[] = [];
  const steps: Step[] = [];
  let currentDistrict: string | null = null;
  let anyError = false;
  let firstFailing: string | null = null;

  for (const r of ordered) {
    const district = districtOf(r.path);
    if (district !== currentDistrict) {
      steps.push({ kind: 'hop', district });
      currentDistrict = district;
    }
    let worst: Worst = null;
    for (const f of r.findings) {
      if (f.severity === 'error') {
        worst = 'error';
        break;
      }
      if (f.severity === 'warning') worst = 'warning';
      else if (worst === null) worst = 'info';
    }
    const failing = worst === 'error';
    buildings.push({
      id: r.path,
      kind: 'file',
      label: r.path.split('/').pop() ?? r.path,
      district,
      width: clamp(0.8 + r.functions.length * 0.035, 0.8, 1.5),
      height: clamp(0.7 + Math.log2(r.loc + 1) * 0.42, 0.8, 5),
      failing,
      worst,
      healed: false
    });
    steps.push({ kind: 'build', id: r.path, eventIndex: null, district });
    if (failing) {
      steps.push({ kind: 'collapse', id: r.path, eventIndex: null });
      anyError = true;
      if (firstFailing === null) firstFailing = r.path;
    }
  }

  return {
    mode: 'scan',
    buildings,
    steps,
    ignored: [],
    failingId: firstFailing,
    healedId: null,
    ending: anyError ? 'fail' : 'ok'
  };
}

/** D14: events for the lastCollapsedRef lifecycle. */
export type LastCollapsedEvent =
  | { kind: 'collapsed'; id: string }
  | { kind: 'runStart'; applyFix: boolean };

/**
 * Pure reducer for lastCollapsedRef (D14).
 * - collapsed: the ref takes the collapsed building id.
 * - runStart: the ref is cleared. `snapshot` is the previous value for an apply-fix run, else null.
 */
export function nextLastCollapsed(
  prev: string | null,
  event: LastCollapsedEvent
): { next: string | null; snapshot: string | null } {
  if (event.kind === 'collapsed') return { next: event.id, snapshot: null };
  return { next: null, snapshot: event.applyFix ? prev : null };
}
