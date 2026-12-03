import type { Step, Timeline } from './timeline';
import type { ScenePhase } from '../types';

/** Pure module: no React, Three.js, window or settings. Types only are imported. */

export const INTRO_MAX_MS = 4000;
export const HOLD_MIN_MS = 800;
export const HOLD_MAX_MS = 1500;
export const REDUCED_INTRO_MS = 600;
export const REDUCED_RUN_MAX_MS = 5000;
export const SCAN_RUN_MAX_MS = 30000;
export const STAGE_NAMES = ['scaffold', 'floors', 'lights'] as const;
export type Stage = (typeof STAGE_NAMES)[number];
/** Fraction of its own rise at which an interrupted building starts to collapse (D5). */
export const INTERRUPT_AT = 0.5;
/** Delay between the end of the last entry and the healed/fail ending (D9). */
export const HEALED_DELAY_MS = 400;

const NOMINAL = {
  flyInMs: 1600,
  holdMs: 1000,
  turnMs: 700,
  buildSnippetMs: 900,
  buildScanMs: 400,
  collapseMs: 1300,
  hopMs: 600,
  reducedCollapseMs: 150,
  reducedHoldMs: REDUCED_INTRO_MS / 2,
  reducedTurnMs: REDUCED_INTRO_MS / 2,
} as const;

export interface IntroPlan {
  /** 0 in reduced motion. */
  flyInMs: number;
  holdMs: number;
  turnMs: number;
  /** Execution_Start offset from run start. */
  totalMs: number;
}

function finiteOr(v: number | undefined, dflt: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : dflt;
}

/** Clamps any requested durations into the rules of Requirements 3.2, 3.5 and 3.8. */
export function makeIntroPlan(opts: {
  reducedMotion: boolean;
  flyInMs?: number;
  holdMs?: number;
  turnMs?: number;
}): IntroPlan {
  if (opts.reducedMotion) {
    const holdMs = NOMINAL.reducedHoldMs;
    const turnMs = NOMINAL.reducedTurnMs;
    return { flyInMs: 0, holdMs, turnMs, totalMs: REDUCED_INTRO_MS };
  }
  const holdMs = Math.min(HOLD_MAX_MS, Math.max(HOLD_MIN_MS, finiteOr(opts.holdMs, NOMINAL.holdMs)));
  let flyInMs = finiteOr(opts.flyInMs, NOMINAL.flyInMs);
  let turnMs = finiteOr(opts.turnMs, NOMINAL.turnMs);
  // Shrink the fly-in first, then the turn, until the total fits INTRO_MAX_MS.
  flyInMs = Math.min(flyInMs, Math.max(0, INTRO_MAX_MS - holdMs - turnMs));
  turnMs = Math.min(turnMs, Math.max(0, INTRO_MAX_MS - holdMs - flyInMs));
  return { flyInMs, holdMs, turnMs, totalMs: flyInMs + holdMs + turnMs };
}

export interface Entry {
  step: Step;
  /** Relative to Execution_Start. */
  startMs: number;
  /**
   * For a build: the full duration of its rise (stage progress is (t - startMs) / durMs).
   * For an interrupted build the collapse entry starts at startMs + endsAt * durMs.
   */
  durMs: number;
  /** For an interrupted build: fraction of the rise at which the collapse took over. */
  endsAt?: number;
}

export interface Schedule {
  intro: IntroPlan;
  entries: Entry[];
  /** From run start (intro included) to the end of the last entry. */
  totalMs: number;
}

function entryEnd(e: Entry): number {
  // An interrupted build ends where the collapse takes over.
  return e.startMs + (e.endsAt !== undefined ? e.endsAt * e.durMs : e.durMs);
}

/** Scales all start times and durations down when the natural length exceeds the budget. */
function fitToBudget(entries: Entry[], budgetMs: number): Entry[] {
  const budget = Math.max(0, budgetMs);
  let natural = 0;
  for (const e of entries) natural = Math.max(natural, entryEnd(e));
  if (natural <= budget) return entries;
  const factor = natural > 0 ? budget / natural : 0;
  const floor6 = (v: number) => Math.floor(v * 1e6) / 1e6;
  return entries.map((e) => {
    const startMs = Math.min(floor6(e.startMs * factor), budget);
    const durMs = Math.min(floor6(e.durMs * factor), budget - startMs);
    return { ...e, startMs, durMs };
  });
}

export function buildSchedule(tl: Timeline, opts: { reducedMotion: boolean }): Schedule {
  const reduced = opts.reducedMotion;
  const intro = makeIntroPlan({ reducedMotion: reduced });
  const buildMs = reduced ? 0 : tl.mode === 'scan' ? NOMINAL.buildScanMs : NOMINAL.buildSnippetMs;
  const collapseMs = reduced ? NOMINAL.reducedCollapseMs : NOMINAL.collapseMs;
  const hopMs = reduced ? 0 : NOMINAL.hopMs;

  const entries: Entry[] = [];
  let cursor = 0;
  for (const step of tl.steps) {
    if (step.kind === 'build') {
      const entry: Entry = { step, startMs: cursor, durMs: buildMs };
      if (step.interruptedBy) {
        entry.endsAt = INTERRUPT_AT;
        cursor += INTERRUPT_AT * buildMs;
      } else {
        cursor += buildMs;
      }
      entries.push(entry);
    } else if (step.kind === 'collapse') {
      entries.push({ step, startMs: cursor, durMs: collapseMs });
      cursor += collapseMs;
    } else {
      entries.push({ step, startMs: cursor, durMs: hopMs });
      cursor += hopMs;
    }
  }

  let budget = Infinity;
  if (reduced) budget = REDUCED_RUN_MAX_MS - intro.totalMs;
  if (tl.mode === 'scan') budget = Math.min(budget, SCAN_RUN_MAX_MS - intro.totalMs);
  const fitted = Number.isFinite(budget) ? fitToBudget(entries, budget) : entries;

  let end = 0;
  for (const e of fitted) end = Math.max(end, entryEnd(e));
  return { intro, entries: fitted, totalMs: intro.totalMs + end };
}

// ---------------------------------------------------------------------------
// Scene state (pure)
// ---------------------------------------------------------------------------

export type BuildStatus = 'unbuilt' | 'building' | 'built' | 'healed' | 'collapsing' | 'collapsed';

export interface BuildingVisual {
  status: BuildStatus;
  /** null while unbuilt. */
  stage: Stage | null;
  /** 0..1 progress inside the current stage. */
  stageT: number;
  /** 0..1 fracture veins, independent of crumble. */
  crack: number;
  /** 0..1 falling apart. */
  crumble: number;
}

export interface SceneState {
  buildings: Map<string, BuildingVisual>;
  focus: { kind: 'building'; id: string } | { kind: 'district'; district: string } | { kind: 'idle' };
  collapseStarted: boolean;
  collapseDone: boolean;
  done: boolean;
}

/** Share of a collapse spent cracking before the building falls apart. */
const CRACK_FRACTION = 0.4;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function stageAtProgress(p: number): { stage: Stage; stageT: number } {
  const scaled = clamp01(p) * STAGE_NAMES.length;
  const idx = Math.min(STAGE_NAMES.length - 1, Math.floor(scaled));
  return { stage: STAGE_NAMES[idx], stageT: clamp01(scaled - idx) };
}

/**
 * Pure function of its arguments. `tMs` counts from Execution_Start; negative values mean the intro
 * is still playing, so no building has been created.
 */
export function sceneAt(
  s: Schedule,
  tl: Timeline,
  tMs: number,
  opts: { reducedMotion: boolean }
): SceneState {
  const buildings = new Map<string, BuildingVisual>();
  const healedIds = new Set<string>();
  for (const b of tl.buildings) {
    buildings.set(b.id, { status: 'unbuilt', stage: null, stageT: 0, crack: 0, crumble: 0 });
    if (b.healed) healedIds.add(b.id);
  }

  let collapseStarted = false;
  let collapseDone = false;
  let lastStarted: Entry | null = null;
  let end = 0;

  // Pass 1: builds. Pass 2: collapses, which override the state of their building.
  for (const e of s.entries) {
    end = Math.max(end, e.startMs + e.durMs, entryEnd(e));
    if (tMs < e.startMs) continue;
    lastStarted = e;
    if (e.step.kind !== 'build') continue;
    const v = buildings.get(e.step.id);
    if (!v) continue;
    const interrupted = e.endsAt !== undefined;
    const rawP = e.durMs > 0 ? (tMs - e.startMs) / e.durMs : 1;
    let p = clamp01(rawP);
    if (opts.reducedMotion) p = interrupted ? e.endsAt! : 1;
    else if (interrupted) p = Math.min(p, e.endsAt!);
    const { stage, stageT } = stageAtProgress(p);
    v.stage = stage;
    v.stageT = stageT;
    const complete = !interrupted && p >= 1;
    v.status = complete ? (healedIds.has(e.step.id) ? 'healed' : 'built') : 'building';
  }

  for (const e of s.entries) {
    if (e.step.kind !== 'collapse' || tMs < e.startMs) continue;
    const v = buildings.get(e.step.id);
    collapseStarted = true;
    const local = tMs - e.startMs;
    const crackMs = e.durMs * CRACK_FRACTION;
    const fallMs = e.durMs - crackMs;
    const crack = crackMs > 0 ? clamp01(local / crackMs) : 1;
    const crumble = fallMs > 0 ? clamp01((local - crackMs) / fallMs) : 1;
    const finished = local >= e.durMs;
    if (finished) collapseDone = true;
    if (v) {
      v.status = finished ? 'collapsed' : 'collapsing';
      v.crack = finished ? 1 : crack;
      v.crumble = finished ? 1 : crumble;
      // An interrupted building keeps the stage it had at the interrupt; others keep theirs.
    }
  }

  const done = tMs >= 0 && tMs >= end;
  let focus: SceneState['focus'] = { kind: 'idle' };
  if (lastStarted && !done) {
    focus =
      lastStarted.step.kind === 'hop'
        ? { kind: 'district', district: lastStarted.step.district }
        : { kind: 'building', id: lastStarted.step.id };
  }

  return { buildings, focus, collapseStarted, collapseDone, done };
}

// ---------------------------------------------------------------------------
// Lab phase and pumpkin
// ---------------------------------------------------------------------------

/** Playback phase local to Code Lab. `ScenePhase` is not extended (D3). */
export type LabPhase = 'EMPTY' | 'LOADING' | 'INTRO' | 'EXECUTING' | 'DONE_OK' | 'DONE_FAIL';

export function pumpkinPhaseOf(
  lab: LabPhase,
  scene: Pick<SceneState, 'collapseStarted' | 'collapseDone'>
): ScenePhase {
  switch (lab) {
    case 'EXECUTING':
      return scene.collapseDone ? 'FUEL_DEPLETED' : scene.collapseStarted ? 'COLLISION_CRUMBLING' : 'RUNNING';
    case 'DONE_FAIL':
      return 'FUEL_DEPLETED';
    case 'DONE_OK':
      return 'HEALED';
    default:
      return 'PREVIEW_HEALTHY';
  }
}

export interface V3 {
  x: number;
  y: number;
  z: number;
}

/** turn01: 0 faces the camera, 1 has its back to the camera. */
export interface IntroPose extends V3 {
  turn01: number;
}

const smooth = (t: number) => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};

/**
 * Pumpkin pose during the intro. `tMs` counts from run start (0 .. plan.totalMs), so it is
 * `sceneAt`'s time plus `plan.totalMs`. Fly-in start -> hold anchor, hold facing the camera, then turn.
 */
export function introPoseAt(plan: IntroPlan, tMs: number, anchors: { start: V3; hold: V3 }): IntroPose {
  const { start, hold } = anchors;
  const t = Number.isFinite(tMs) ? Math.max(0, tMs) : 0;
  let k = 1;
  if (plan.flyInMs > 0) k = smooth(t / plan.flyInMs);
  const turnStart = plan.flyInMs + plan.holdMs;
  const turn01 = plan.turnMs > 0 ? smooth((t - turnStart) / plan.turnMs) : t >= turnStart ? 1 : 0;
  return {
    x: start.x + (hold.x - start.x) * k,
    y: start.y + (hold.y - start.y) * k,
    z: start.z + (hold.z - start.z) * k,
    turn01
  };
}