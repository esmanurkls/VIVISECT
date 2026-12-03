# Design Document

## Overview

This design turns a Code Lab run into a cinematic construction scene. The input becomes a large, centered panel. The scene starts as an empty foggy plot. The Kiro-Lantern pumpkin flies in, faces the camera, turns away, and that turn starts playback. Buildings then rise in the order in which functions are first entered in the recorded trace (snippets), or in scan order grouped by district (GitHub and ZIP projects). A failing building cracks and collapses. An autopsy card anchored in 3D above the ruin offers "Go to code", "Fix with Kiro" and "Proof".

A run with outcome `ok` ends with the Pumpkin's existing victory lap, wink and sleep (the `HEALED` behavior of `KiroLanternPumpkin`). When the user applies a built-in sample's fix ("Apply fix") and that run is `ok`, the building that collapsed in the previous run is rebuilt on the empty plot and shown in the theme's `healed` color with a heal-ring sweep, a halo marker and a text label.

### Design principle: derive the scene from a pure schedule

Today `CodeStudio.tsx` drives the scene with `setPhase` plus a `progress` number, and rebuilds the whole `CityBuilding[]` on every tick (`city` useMemo). That model cannot express "a building does not exist yet", and its layout changes whenever the building list changes.

The new design splits the work in three layers:

1. **Timeline (pure).** `SnippetRun.events` + `failure`, or the project file reports, are turned into an ordered list of `build` and `collapse` steps. Nothing is invented. The same input always gives the same timeline.
2. **Schedule (pure).** Steps get start times and durations, fitted to the time budgets in the requirements (intro 4 s, reduced motion 5 s, scans 30 s).
3. **Scene state (pure).** `sceneAt(schedule, tMs)` returns, for every building, its status (`unbuilt`, `building`, `built`, `collapsing`, `collapsed`), its construction stage, crack and crumble amounts, and where the pumpkin should be.

The React layer owns a single playback clock (one `requestAnimationFrame` loop guarded by a run token). Every frame it calls `sceneAt` and passes the result to the 3D scene. Cancelling a run means bumping the token and stopping the loop. There are no per-step timers to leak (Requirement 11.7).

The layout is computed once from the complete list of buildings that the timeline will create (Requirement 9.3), so a building never moves when later ones appear.

### Decisions and resolved ambiguities

| # | Decision | Rationale |
|---|---|---|
| D1 | Pure logic lives in new modules under `src/engine/` (`layout.ts`, `scanOrder.ts`, `timeline.ts`, `schedule.ts`, `anchor.ts`, `highlight.ts`) and `src/audio/cues.ts`. None imports React, Three.js, `window` or `settings`. | Requirement 15.5. Workspace rule: logic in `engine/`. |
| D2 | `layoutCity` moves from `three/CityStage.tsx` to `engine/layout.ts`. `CityStage.tsx` re-exports it so `Landing.tsx` and `demoCity.ts` keep compiling. | The function is pure and must be tested in Node. |
| D3 | The existing `ScenePhase` type is not extended. `RaceStudio.tsx` and `VivisectStage.tsx` use it, and Requirement 14.1 forbids changing their behavior. Code Lab gets its own `LabPhase` type. | Scope protection. |
| D4 | `CityStage` and `KiroLanternPumpkin` get new optional props. When the new props are absent they behave exactly as today. `Landing.tsx` (demo city) and the race case are unaffected. | Requirement 14.1. |
| D5 | Collapse of a failing function happens at the position of its first `throw` event. If nothing was built between the function's creation and that `throw`, the collapse starts halfway through the building's own rise (`INTERRUPT_AT = 0.5`, stage `floors`). Otherwise the building finished before the `throw` was reached. Ordering is truthful. Durations are presentational, because construction time is not derived from `TraceEvent.t`. | Requirements 5.1, 5.2, 4.8. |
| D6 | Requirement 5.3 ("stop constructing buildings not yet created") applies to snippet runs, where one failure ends execution. In a static scan every file is independent, so after a file collapses the next files are still built (Requirement 8.3 says collapse "during its construction", and 8.2 requires the districts to finish). | A scan has no single failure point. |
| D7 | The failing building for a snippet is `autopsy.buildingId` when it names a declared function that was entered, else `run.failure.id` under the same rule, else the top-level building. `CodeStudio` passes this id into `buildSnippetTimeline` as `opts.failingId`. | `explainRun` can point at a different function than `failure.id` (race finding). The card and the collapse must agree. The id still comes from the same run, so no event is invented. |
| D8 | Reduced motion shortens the intro to 0.6 s (fly-in omitted). The 0.8 to 1.5 s hold of Requirement 3.2 applies when Reduced_Motion is false. Requirement 3.5 takes precedence in reduced mode. | The two criteria conflict for reduced mode. |
| D9 | `ScenePhase` driven sounds (`usePhaseSounds`) are no longer used by Code Lab. Code Lab uses the new cue batcher (`audio/cues.ts`) for the four Cue_Event types. The healed ending keeps its existing chime: `CodeStudio` calls `sfx.heal()` once when the lab phase becomes `DONE_OK`, 400 ms after the last schedule entry ends (`HEALED_DELAY_MS`), which is outside `SFX_OVERLAP_WINDOW_MS` of the last Building cue. The wink sound still comes from `KiroLanternPumpkin` (`sfx.wink()`). `RaceStudio` keeps `usePhaseSounds`. | Requirements 12.7, 12.12 to 12.14 need one cue per overlap group. Running both would double the sound. `usePhaseSounds` is the only place that calls `sfx.heal()` today, so dropping it without a replacement would silence the healed ending. |
| D10 | Code Lab keeps a healed ending. (a) Every run with outcome `ok` ends with the Pumpkin in the existing `HEALED` phase: victory lap, wink, sleep. The final lab phase `DONE_OK` maps to the Pumpkin's `phase="HEALED"` prop through a pure function `pumpkinPhaseOf` (see "Lab phase to Pumpkin phase"). `ScenePhase` and `RaceStudio` are not changed. (b) Only the Previous_Collapsed_Building is shown in the Healed_State, and only after an Apply_Fix_Run with outcome `ok`. All other buildings of that run are healthy. (c) "Healed" in Code Lab means: the fixed source really ran in the Sandbox and finished with outcome `ok`. A source edit alone never produces it (Requirements 11.5, 11.12, 11.13). The race case keeps its own rule (healed only after the real `node --test` regression) and is untouched. | Requirements 5.11, 5.12, 11.8 to 11.13, 12.15, 12.16. Replaces the earlier decision that Code Lab never uses healed. |
| D11 | The Code_Viewer uses a small tokenizer (`engine/highlight.ts`) instead of a new dependency. It highlights from the original source text, so line numbers match the user's source (Requirement 7.5). | No new runtime dependency. `acorn` cannot tokenize TypeScript. |
| D12 | The Autopsy_Card is a DOM overlay positioned from a projected 3D anchor, not a drei `<Html>` child. | Clamping to the viewport (Requirement 6.5) and keyboard focus are simpler in the DOM. |
| D13 | Test tooling is `vitest@^2.1` with `fast-check@^3`. | Current Vitest releases need Vite 6.4 or newer and Node 22 ([Vitest guide](https://vitest.dev/guide/)). `apps/web` uses Vite 5.4, so Vitest 2.x is the compatible line. Content was rephrased for compliance with licensing restrictions. |
| D14 | The Previous_Collapsed_Building id lives in `CodeStudio` as a ref (`lastCollapsedRef`), not in the timeline. It is set when a snippet run's Failing_Building has finished collapsing (`SceneState.collapseDone`). At the moment a new run's data is ready (the same moment the scene is cleared), `CodeStudio` takes a snapshot `previousCollapsedId = applyFix ? lastCollapsedRef.current : null` and then sets the ref to `null`. If the new run collapses, the ref is set again. The snapshot is passed to `buildSnippetTimeline`. | Only an Apply_Fix_Run may consume the id (11.8, 11.10). Clearing on every other run (paste, sample, Run again, scan) means a later fix cannot heal a building from an older run. A load error happens before the snapshot point, so the ref survives it. A run cancelled before its collapse completed never sets the ref. |
| D15 | The healed decision is a pure function in `engine/timeline.ts`: `resolveHealedId({ fixed, outcome, previousCollapsedId, createdIds, worstOf })`. It returns the id only when `fixed` is true, `outcome === 'ok'`, `previousCollapsedId` is not null, that id is among the buildings the new run creates, and its `worst` severity is not `error`. Otherwise it returns `null`. The timeline carries the result as `Timeline.healedId`, and `BuildingSpec.healed` / `Step.healed` mark the building. | Makes Requirement 11.8 to 11.13 testable in Node (Property 17) without React. The "id is created by the new run" check covers a gap in 11.10: a fix that renames or removes the failed function has no building to heal, so the run ends with the regular healthy ending. The `worst !== 'error'` check keeps a building with a static error finding from being called healed, which matches how the current `CodeStudio` treats buildings with findings. |
| D16 | Layout does not try to keep the healed building at the position it had in the failed run. `layoutCity` is deterministic for the same ordered building list (Requirement 9.4), but the fixed source usually has different widths or a different set of buildings (the failed run stopped at the throw). The rebuilt building takes the position that the layout of the new run gives it. | The scene is cleared before every run (Requirement 2.4), so no requirement needs the old position. Forcing it would break the rule that layout depends only on the current building list. |
| D17 | A Static_Scan with no file that has an `error` finding ends in `DONE_OK` and plays the same healed ending as before this change (`lab.healed.noCollapse` or `lab.healed.cleanCity` pill). A scan never produces a Healed_State building, because "Apply fix" exists only for snippet samples. | Requirement 5.11 is written for runs with outcome `ok`. A scan has no outcome, and the current `CodeStudio` already plays HEALED for a clean scan. Keeping that behavior changes nothing for scan users. This is an assumption. Say so if scans should end without the lap. |
| D18 | The `EXORCISING` Pumpkin phase is not used by Code Lab. An Apply_Fix_Run plays the normal intro and construction, then the healed ending. | Requirement 11.6 and 3.1 define the run start. `EXORCISING` stays available to `RaceStudio`. |

### Requirement conflicts and resolutions

| Conflict | Resolution |
|---|---|
| Requirement 3.2 (hold of 0.8 to 1.5 s) against 3.5 (reduced intro of at most 1.0 s with no fly-in) | D8: the hold applies when Reduced_Motion is false. |
| Requirement 5.6 (a finished building with no failure is healthy) against 5.11 and 5.12 (an `ok` run plays the healed ending) | Both hold. Buildings of an `ok` run are drawn healthy. The Pumpkin plays the `HEALED` ending (D10 a). Only the Previous_Collapsed_Building is drawn in the Healed_State (D10 b). |
| Requirement 5.11 (outcome `ok`) against Static_Scans, which have no outcome | D17: a scan with no `error` finding counts as `ok` for the ending. |
| Requirement 11.8 and 11.10 against a fix that renames or drops the failed function | D15: no building to heal, so the regular healthy ending plays and no heal ring is shown. |
| Requirement 12.15 (skip the victory lap) | `KiroLanternPumpkin` already does this: its `HEALED` branch skips the lap and the wink when `reducedMotion` is true and goes to the sleep pose. No change to that branch. |
| Requirement 12.16 (static ring marker, no sweep) against the current `CodeBuilding`, which hides the ring when `reducedMotion` is true | The halo marker (see `CodeBuilding` changes) is always present in the Healed_State. Only the sweep depends on `reducedMotion`. |
| Requirement 12.7 lists four cue types, but the healed ending has its own chime | D9: the chime is played outside the cue batcher, after a delay that keeps it out of the overlap window. |

### Out of scope

The race case (`RaceStudio.tsx`, `VivisectStage.tsx`, `ConduitPulses.tsx`, `FirstDivergencePanel.tsx`, `TimelineScrubber.tsx`, `VerificationModal.tsx`) and the "Proof as a real regression test" flow. "Proof" here shows recorded evidence only.

## Architecture

### Module map

```mermaid
flowchart LR
  subgraph Pure["Pure, Node-testable (engine/, audio/cues.ts)"]
    PARSE[parse.ts] --> INSTR[instrument.ts]
    ANALYZE[analyze.ts]
    RUN[run.ts types]
    SO[scanOrder.ts]
    TL[timeline.ts]
    SCH[schedule.ts]
    LAY[layout.ts]
    ANC[anchor.ts]
    HL[highlight.ts]
    CUES[audio/cues.ts]
  end
  RUN --> TL
  ANALYZE --> TL
  SO --> TL
  TL --> SCH
  TL --> LAY
  subgraph UI["React / Three (browser only)"]
    CS[CodeStudio.tsx]
    IP[InputPanel.tsx]
    AC[AutopsyCard.tsx]
    CV[CodeViewer.tsx]
    LG[LegendOverlay.tsx]
    BI[BuildingIndex.tsx]
    STAGE[CityStage.tsx]
    BLD[CodeBuilding.tsx]
    PUMP[KiroLanternPumpkin.tsx]
    CA[CardAnchor.tsx]
    SFX[audio/sfx.ts]
  end
  CS --> IP
  CS --> AC
  CS --> CV
  CS --> LG
  CS --> BI
  CS --> STAGE
  SCH --> CS
  LAY --> STAGE
  STAGE --> BLD
  STAGE --> PUMP
  STAGE --> CA
  ANC --> AC
  HL --> CV
  CUES --> SFX
  CS --> CUES
```

### Playback state machine

`LabPhase` is local to Code Lab.

```mermaid
stateDiagram-v2
  [*] --> EMPTY: Code Lab opens
  EMPTY --> LOADING: user starts a run (snippet or scan)
  LOADING --> EMPTY: load error
  LOADING --> INTRO: SnippetRun / Project ready, plot cleared
  INTRO --> EXECUTING: turn complete or skip (Execution_Start)
  EXECUTING --> DONE_FAIL: last entry finished, a Failing_Building collapsed
  EXECUTING --> DONE_OK: last entry finished plus HEALED_DELAY_MS, outcome ok (or scan without error finding)
  DONE_FAIL --> LOADING: Run again / new run / Apply fix
  DONE_OK --> LOADING: Run again / new run
  EXECUTING --> LOADING: new run (cancel token)
  INTRO --> LOADING: new run (cancel token)
```

```ts
export type LabPhase = 'EMPTY' | 'LOADING' | 'INTRO' | 'EXECUTING' | 'DONE_OK' | 'DONE_FAIL';
export const HEALED_DELAY_MS = 400;
```

#### Lab phase to Pumpkin phase

`KiroLanternPumpkin` takes a single `phase: ScenePhase` prop (`apps/web/src/types.ts`). Its `useFrame` loop enters the `HEALED` branch only while `phase === 'HEALED'`. It records `healStartTime` on the first frame in that phase and resets it, and the `winkedRef` flag, on any other phase. The branch then runs by elapsed time: a victory lap along `flightPoints` for 1.9 s, a wink at `rest` until 3.9 s, then the sleep pose (eyes closed, "Z z z"). With `reducedMotion` true, the first two acts are skipped and the sleep pose is used directly. So the whole ending is driven by the `phase` prop alone, and Code Lab only has to hold `phase="HEALED"` after the last building is done.

The mapping is a pure function in `engine/schedule.ts`. It imports `ScenePhase` as a type only, so it runs in Node.

```ts
import type { ScenePhase } from '../types';

export function pumpkinPhaseOf(lab: LabPhase, scene: Pick<SceneState, 'collapseStarted' | 'collapseDone'>): ScenePhase {
  switch (lab) {
    case 'EXECUTING':
      return scene.collapseDone ? 'FUEL_DEPLETED' : scene.collapseStarted ? 'COLLISION_CRUMBLING' : 'RUNNING';
    case 'DONE_FAIL': return 'FUEL_DEPLETED';
    case 'DONE_OK': return 'HEALED';
    default: return 'PREVIEW_HEALTHY';   // EMPTY, LOADING, INTRO (the intro pose comes from the `intro` prop)
  }
}
```

| `LabPhase` | Pumpkin `phase` | Notes |
|---|---|---|
| `EMPTY`, `LOADING`, `INTRO` | `PREVIEW_HEALTHY` | During `INTRO` the new `intro` prop overrides position and yaw. |
| `EXECUTING` | `RUNNING`, then `COLLISION_CRUMBLING`, then `FUEL_DEPLETED` | The last two only when the Failing_Building collapses. |
| `DONE_FAIL` | `FUEL_DEPLETED` | No ending animation. |
| `DONE_OK` | `HEALED` | Victory lap, wink, sleep. In Reduced_Motion, directly the sleep pose. |

`ScenePhase`, the `HEALED` branch of the Pumpkin, and `RaceStudio` keep their current semantics. A new run always passes through `LOADING` and `INTRO`, so `phase` leaves `HEALED` and the Pumpkin resets `healStartTime` and `winkedRef`. A second `ok` run therefore replays the full ending.

### Run sequence

```mermaid
sequenceDiagram
  participant U as User
  participant CS as CodeStudio
  participant E as engine (pure)
  participant ST as CityStage
  participant S as sfx via CueBatcher
  U->>CS: start run
  CS->>CS: ++token, clear scene (zero buildings)
  CS->>E: runSnippet / analyze (async)
  E-->>CS: SnippetRun or reports
  CS->>E: buildTimeline, layoutCity(all buildings), buildSchedule
  CS->>CS: collapse Input_Panel
  loop every animation frame (token still current)
    CS->>E: sceneAt(schedule, tMs)
    CS->>ST: SceneState + layout
    CS->>S: cue events when status changes
  end
  ST-->>CS: onAnchor(screen x, y) for the failing building
  CS->>U: Autopsy_Card after collapse completes
```

### Why a single clock

The previous `play()` function chained `await sleep()` calls and `setTimeout`s. With a token it could already cancel, but each step was a separate timer and the scene state was spread over `phase`, `progress`, `visited` and `crumble` values. A single clock plus a pure `sceneAt` gives three benefits: replay is deterministic (Requirement 11.2), skipping is a clock jump (Requirement 3.6), and the budget rules can be tested without a browser.

## Components and Interfaces

### New and changed files

| File | Kind | Layer | Purpose |
|---|---|---|---|
| `src/engine/layout.ts` | new | pure | `layoutCity`, `footprintOf`, `footprintsOverlap` |
| `src/engine/scanOrder.ts` | new | pure | `scanOrder` grouped by district |
| `src/engine/timeline.ts` | new | pure | event classification, snippet and scan timelines, `resolveHealedId`, `nextLastCollapsed` (reducer for D14) |
| `src/engine/schedule.ts` | new | pure | intro plan, schedule fitting, `sceneAt`, `LabPhase`, `pumpkinPhaseOf` |
| `src/engine/anchor.ts` | new | pure | `clampToViewport` |
| `src/engine/highlight.ts` | new | pure | line-preserving tokenizer for the Code_Viewer |
| `src/audio/cues.ts` | new | pure + small class | cue priority, grouping, `CueBatcher` |
| `src/engine/instrument.ts` | change | pure | escape U+2028/U+2029 in ids (Requirement 10.3) |
| `src/i18n.ts` | change | | new keys in `en` and `tr`; export `DICT` for the parity test |
| `src/components/InputPanel.tsx` | new | UI | centered four-tab panel |
| `src/components/AutopsyCard.tsx` | new | UI | anchored card, three actions, evidence/cause sections |
| `src/components/CodeViewer.tsx` | new | UI | read-only highlighted viewer |
| `src/components/LegendOverlay.tsx` | new | UI | Legend and Legend_Button, six states including healed |
| `src/components/BuildingIndex.tsx` | new | UI | focusable list that mirrors the buildings for keyboard users |
| `src/components/CodeStudio.tsx` | change | UI | single playback clock, new layout of overlays, remove the `city` rebuild |
| `src/components/Landing.tsx` | change | UI | hero button opens the Code Lab with no run |
| `src/three/CityStage.tsx` | change | 3D | optional `construction` props, empty-plot support, anchor projection |
| `src/three/CodeBuilding.tsx` | change | 3D | optional `visual` prop: stages, cracks, state beacon, healed halo marker (the existing heal-ring sweep is reused) |
| `src/three/KiroLanternPumpkin.tsx` | change | 3D | optional `intro` and `followTarget` props |
| `src/three/CardAnchor.tsx` | new | 3D | projects a world point to screen pixels |
| `src/audio/sfx.ts` | change | audio | new cues `buildStart`, `buildDone`, `executionStart` |
| `apps/web/vitest.config.ts`, `apps/web/test/**` | new | tests | Vitest and fast-check |
| `package.json` (root), `apps/web/package.json` | change | | `test:engine` script, dev dependencies |

`RaceStudio.tsx` and every file it imports are not edited, except that `CityStage.tsx` is not imported by it.

### Shared types (`src/engine/timeline.ts`)

```ts
import type { SnippetRun, TraceEvent } from './run';
import type { FileReport } from './analyze';

export const TOP_ID = '__top';            // same id CodeStudio uses today

export type BuildingKind = 'function' | 'top' | 'file';

/** Everything the layout and the scene need to know about one building. Independent of playback. */
export interface BuildingSpec {
  id: string;
  kind: BuildingKind;
  /** Function or file name. null for the top-level building (label comes from t('lab.topLevel')). */
  label: string | null;
  district: string;      // 'snippet' for runs, districtOf(path) for scans
  width: number;
  height: number;
  failing: boolean;      // Failing_Building
  /** Worst severity of its findings: drives risky vs healthy once built. */
  worst: 'error' | 'warning' | 'info' | null;
  /** true only for the rebuilt Previous_Collapsed_Building of an Apply_Fix_Run with outcome ok. */
  healed: boolean;
}

export type Step =
  | { kind: 'build'; id: string; eventIndex: number | null; district: string; interruptedBy?: string; healed?: true }
  | { kind: 'collapse'; id: string; eventIndex: number | null }
  | { kind: 'hop'; district: string };   // scans only: the pumpkin flies to a district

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
```

### Event classification (Requirements 4.5, 4.11, 4.12)

```ts
/** true = Ignored_Event. Depends only on the event list and the function-id set. */
export function classifyEvents(events: TraceEvent[], functionIds: ReadonlySet<string>): boolean[];
```

An event is ignored when `k === 'enter'` and its id is not in `functionIds`. Non-enter events are never marked ignored. The result is computed once when the run is loaded. It does not take a playback position.

### Snippet timeline (Requirements 4, 5, 11.1)

```ts
export interface SnippetTimelineOpts {
  /** Failing building chosen by the caller (CodeStudio passes autopsy.buildingId). */
  failingId?: string | null;
  /** true when the run was started by "Apply fix" on a sample (Loaded.fixed). Default false. */
  fixed?: boolean;
  /** Snapshot of lastCollapsedRef taken for this run (decision D14). Default null. */
  previousCollapsedId?: string | null;
}

/** Decision D15. Pure: depends on no source text and no playback position. */
export function resolveHealedId(a: {
  fixed: boolean;
  outcome: SnippetRun['outcome'];
  previousCollapsedId: string | null;
  createdIds: readonly string[];
  worstOf: (id: string) => 'error' | 'warning' | 'info' | null;
}): string | null;

export function buildSnippetTimeline(run: SnippetRun, opts?: SnippetTimelineOpts): Timeline;
```

Algorithm:

1. `ids = new Set(run.report.functions.map(f => f.id))`. `ignored = classifyEvents(run.events, ids)`.
2. `created`: walk `run.events` in order. For each non-ignored `enter` whose id was not seen, add a `build` step with `eventIndex = i`. This equals `run.executed` restricted to declared ids (Requirement 4.2, Property 1).
3. Failing building (D7), only when `run.outcome !== 'ok'`:
   - candidate = `opts.failingId ?? run.failure?.id ?? null`.
   - If the candidate is in `ids` and was created in step 2, `failingId = candidate`. Otherwise `failingId = TOP_ID`.
4. Collapse position:
   - Function building: `throwIdx` = index of the first `throw` event with that id. If none exists (hang, loop watchdog, unresponsive), the collapse goes after the last event.
   - Top-level building (failure outside any function, or `syntax`): the `build` step for `TOP_ID` is appended at the collapse position, followed by its `collapse` step (Requirements 4.10, 5.8).
5. Truncate: every `build` step with `eventIndex > throwIdx` is dropped (Requirement 5.3, Property 9). Steps for events before `throwIdx` are kept.
6. Interrupt rule (D5): if the last `build` step before the collapse is the failing building itself, mark it `interruptedBy = 'collapse'`. The schedule then starts the collapse at `INTERRUPT_AT` of that rise.
7. Outcome `ok` with no non-ignored `enter` event: one `build` step for `TOP_ID` (Requirement 4.9).
8. `buildings` has one `BuildingSpec` per `build` step. Function sizes reuse the formulas now in `CodeStudio.tsx`: `height = clamp(0.9 + log2(loc + 1) * 0.6, 1, 4.4)`, `width = clamp(0.85 + complexity * 0.06, 0.85, 1.45)`. Top-level: `height 1.4`, `width 1.1`. `worst` comes from `run.report.findings` for that `fnId`.

9. Healed building (D15): `healedId = resolveHealedId({ fixed: opts.fixed ?? false, outcome: run.outcome, previousCollapsedId: opts.previousCollapsedId ?? null, createdIds: created ids, worstOf })`. If it is not null, the `BuildingSpec` and the `build` step for that id get `healed = true`. The building is still built through all three stages like any other, because it is rebuilt on the empty plot. `Timeline.ending` is `'ok'` when `run.outcome === 'ok'`, else `'fail'`. A non-ok run always has `healedId = null`, so Requirement 11.11 holds by construction.

`buildScanTimeline` sets `healedId = null` on every building and `ending = 'ok'` when no file has an `error` finding (D17).

Declared functions that never appear in an `enter` event get no step and no spec (Requirement 4.4). Their absence from `buildings` also keeps them out of the layout.

### Scan order and scan timeline (Requirements 8, 9.5)

```ts
/** Files grouped by district (districts in order of first appearance of the path-sorted list),
 *  sorted by path inside a district. Deterministic code-unit comparison, no locale. */
export function scanOrder<T extends { path: string }>(files: T[], districtOf: (p: string) => string): T[];

export function buildScanTimeline(reports: FileReport[], districtOf: (p: string) => string): Timeline;
```

Sorting by path alone is not enough to keep districts contiguous. For example `src/a.ts` (district `src`) sorts before `src/a/x.ts` (district `src/a`) and `src/b.ts` (district `src`) sorts after it. `scanOrder` therefore sorts by path first, then groups by district in order of first appearance, then keeps path order inside each group.

`buildScanTimeline` emits, per district, one `hop` step and then one `build` step per file. A file with at least one `error` finding gets `failing: true` and a `collapse` step right after its `build` step (D6). `BuildingSpec` sizes reuse the existing formulas (`height = clamp(0.7 + log2(loc + 1) * 0.42, 0.8, 5)`, `width = clamp(0.8 + functions * 0.035, 0.8, 1.5)`).

`districtOf` is passed in as a parameter. The tests use the real one from `sources.ts`. `sources.ts` imports `fflate`, which is fine in Node.

### Layout (Requirement 9)

```ts
export interface LayoutInput { id: string; district: string; width: number }
export interface Placed extends LayoutInput { x: number; z: number }
export interface Footprint { cx: number; cz: number; half: number }   // axis-aligned square

export const PLINTH_PAD = 0.35;                       // CodeBuilding draws width + 0.35
export function footprintOf(p: Placed): Footprint;    // half = (width + PLINTH_PAD) / 2
export function footprintsOverlap(a: Footprint, b: Footprint): boolean; // strict overlap, touching is allowed

export function layoutCity(items: LayoutInput[]): { placed: Placed[]; radius: number };
```

Changes compared to the current function in `CityStage.tsx`:

- The input has only `id`, `district` and `width`. Health, height and crumble are not inputs, so state changes cannot move a building (Requirement 9.3, Property 4).
- `cell = max(2.0, widestFootprint + 0.15)` instead of the fixed `2.0`. With the current clamp (`width <= 1.5`) the cell stays `2.0`, but the guarantee now holds for any width (Property 3 generates arbitrary widths).
- Blocks keep sorting by size descending. Ties are broken by district name so the result does not depend on `Map` insertion order across equal-size districts. Items inside a block keep input order.
- `radius = max(4, hypot(extentX, extentZ) / 2 + maxHalf)`, so every footprint corner is inside the circle (Requirement 9.6, Property 3).
- Empty input returns `{ placed: [], radius: 4 }`. The current code calls `Math.min(...[])` and returns `Infinity`.
- Positions are finite for finite widths (Requirement 9.2).

`CityStage` calls `layoutCity` once per run on `timeline.buildings`, not on a list that grows during playback.

### Schedule (Requirements 3, 11, 12.5, 8.6)

```ts
export const INTRO_MAX_MS = 4000;
export const HOLD_MIN_MS = 800;
export const HOLD_MAX_MS = 1500;
export const REDUCED_INTRO_MS = 600;
export const REDUCED_RUN_MAX_MS = 5000;
export const SCAN_RUN_MAX_MS = 30000;
export const STAGE_NAMES = ['scaffold', 'floors', 'lights'] as const;
export type Stage = (typeof STAGE_NAMES)[number];
export const INTERRUPT_AT = 0.5;

export interface IntroPlan {
  flyInMs: number;    // 0 in reduced motion
  holdMs: number;
  turnMs: number;
  totalMs: number;    // = Execution_Start offset from run start
}

/** Clamps any requested durations into the rules of Requirements 3.2, 3.5 and 3.8. */
export function makeIntroPlan(opts: { reducedMotion: boolean; flyInMs?: number; holdMs?: number; turnMs?: number }): IntroPlan;

export interface Entry {
  step: Step;
  startMs: number;      // relative to Execution_Start
  durMs: number;
  /** For an interrupted build: fraction at which the collapse took over. */
  endsAt?: number;
}

export interface Schedule {
  intro: IntroPlan;
  entries: Entry[];
  /** From run start (intro included) to the end of the last entry. */
  totalMs: number;
}

export function buildSchedule(tl: Timeline, opts: { reducedMotion: boolean }): Schedule;
```

Nominal durations:

| Item | Normal | Reduced motion |
|---|---|---|
| Intro | fly-in 1600 ms + hold 1000 ms + turn 700 ms = 3300 ms | 300 ms hold + 300 ms turn = 600 ms, no fly-in |
| `build` step (3 stages of equal length) | 900 ms (snippet), 400 ms (scan) | 0 ms. Building appears in its final stage |
| `collapse` | 1300 ms (crack for the first 40 %, fall for the rest) | 150 ms to the final collapsed model |
| `hop` | 600 ms | 0 ms |

`fitToBudget(entries, budgetMs)` scales all start times and durations by `budgetMs / naturalMs` when the natural length exceeds the budget. The budgets are:

- reduced motion: `REDUCED_RUN_MAX_MS - intro.totalMs` (Requirement 12.5, Property 11)
- scans: `SCAN_RUN_MAX_MS - intro.totalMs` (Requirement 8.6, Property 12). The cap is applied to scans of any size, which is stricter than the requirement (more than 60 files) and keeps the function simple.
- normal snippets: no cap, because the number of distinct functions in a pasted snippet is small.

`makeIntroPlan` rules: `holdMs` is clamped to `[800, 1500]` when `reducedMotion` is false. `flyInMs + holdMs + turnMs` is limited to `INTRO_MAX_MS` by shrinking `flyInMs` first, then `turnMs`. When `reducedMotion` is true the plan is the fixed 600 ms plan with `flyInMs = 0`.

### Scene state (pure)

```ts
export type BuildStatus = 'unbuilt' | 'building' | 'built' | 'healed' | 'collapsing' | 'collapsed';

export interface BuildingVisual {
  status: BuildStatus;
  stage: Stage | null;         // null while unbuilt
  stageT: number;              // 0..1 progress inside the current stage
  crack: number;               // 0..1, fracture veins, independent of crumble
  crumble: number;             // 0..1, falling apart
}

export interface SceneState {
  buildings: Map<string, BuildingVisual>;
  /** What the pumpkin follows right now. */
  focus: { kind: 'building'; id: string } | { kind: 'district'; district: string } | { kind: 'idle' };
  collapseStarted: boolean;
  /** Time at which the failing building finished collapsing, if it did. */
  collapseDone: boolean;
  done: boolean;
}

/** tMs counts from Execution_Start. Negative values mean the intro is still playing. */
export function sceneAt(s: Schedule, tl: Timeline, tMs: number, opts: { reducedMotion: boolean }): SceneState;
```

`sceneAt` is a function of its arguments only. It never mutates the schedule. A building keeps `stage = 'lights'` for the rest of the run unless it was interrupted. An interrupted building keeps the stage and `stageT` it had at the interrupt time (Requirement 5.2).

Healed state: a building whose spec has `healed = true` has status `building` while it rises, exactly like any other building. When its `lights` stage completes, its status becomes `healed` instead of `built`, and it stays `healed` for the rest of the run. No other building ever has status `healed`, and `sceneAt` never returns `healed` for a building whose spec has `healed = false`. The stage timing, the durations and the Reduced_Motion budget are the same as for a normal build, so the schedule length does not change. The heal-ring sweep itself is a presentation effect that `CodeBuilding` starts when its `health` prop changes to `healed` (existing behavior), so `sceneAt` carries no sweep progress.

Intro pose for the pumpkin:

```ts
export interface IntroPose { x: number; y: number; z: number; turn01: number }   // turn01: 0 faces the camera, 1 back to the camera
export function introPoseAt(plan: IntroPlan, tMs: number, anchors: { start: V3; hold: V3 }): IntroPose;
```

`CityStage` computes `anchors` from the layout radius and camera distance. The pumpkin component turns `turn01` into a yaw relative to the real camera position, so "faces the camera" stays true when the user has rotated the orbit controls.

### Anchor clamping (Requirement 6.5)

```ts
export interface Box { w: number; h: number }
export function clampToViewport(anchor: { x: number; y: number }, card: Box, viewport: Box, margin?: number): { x: number; y: number };
```

`x` and `y` are the card's center in pixels. The result keeps the whole card inside `[margin, viewport - margin]`. If the card is larger than the viewport on an axis, it is centered on that axis.

### SFX cues (Requirements 12.6 to 12.14)

```ts
export const SFX_OVERLAP_WINDOW_MS = 150;
export type CueType = 'build-start' | 'build-done' | 'collapse' | 'execution-start';
export const CUE_PRIORITY: Record<CueType, number> = { collapse: 4, 'execution-start': 3, 'build-done': 2, 'build-start': 1 };

export interface CueEvent { type: CueType; atMs: number }

/** Groups events (sorted by atMs) into windows anchored at the first event of each group:
 *  an event joins the group while atMs - anchor <= SFX_OVERLAP_WINDOW_MS. One cue per group,
 *  the type of the highest-priority event. */
export function selectCues(events: CueEvent[]): CueEvent[];   // result atMs = group anchor

export class CueBatcher {
  constructor(play: (t: CueType) => void, now: () => number, setTimer: (fn: () => void, ms: number) => unknown, clearTimer: (h: unknown) => void);
  push(type: CueType): void;   // opens a window on the first event, plays one cue when it closes
  cancel(): void;              // drops the open window (new run, unmount)
}
```

The healed ending is not a fifth Cue_Event type. When the lab phase becomes `DONE_OK`, `CodeStudio` calls `sfx.heal()` directly (D9). `HEALED_DELAY_MS` (400 ms) is larger than `SFX_OVERLAP_WINDOW_MS` (150 ms), so the chime never falls into the window of the last `build-done` cue. A Healed_State building completes like any other building and produces the normal `build-done` cue. `sfx.heal()` keeps its existing `enabled` guard, so no audio plays while `sound` is off (Requirement 12.6).

`CueBatcher` takes its clock and timer as constructor arguments, so a unit test can drive it without real time. `sfx.ts` gets three methods next to the existing ones: `buildStart()` (short tick), `buildDone()` (soft chime), `executionStart()` (whoosh variant). The collapse cue reuses `crash()`. All methods keep the existing `if (!this.enabled) return` guard, so Requirement 12.6 holds.

### Highlight (Requirement 7)

```ts
export type TokenKind = 'kw' | 'str' | 'num' | 'com' | 'plain';
export interface Token { text: string; kind: TokenKind }
/** One token array per source line. Concatenating the lines with '\n' gives back the input. */
export function tokenizeLines(source: string): Token[][];
```

It is a regex scanner with state for block comments and template literals that span lines. Round-trip and line count are checked by unit tests.

### UI components

**`InputPanel`** (Requirement 1, 13.4). A centered panel over the scene. Props: `open`, `tab`, `onTab`, `code`, `onCode`, `ghUrl`, `onGhUrl`, `busy`, `error`, `onRunCode`, `onScanGithub`, `onZip`, `onSample`, `onCollapse`. Tabs are a WAI-ARIA tablist with arrow-key navigation, in the order Paste code, GitHub URL, ZIP, Samples. All labels use new `panel.tab.*` keys. The panel is `position: absolute; inset: 0; display: grid; place-items: center` inside the scene container. It collapses with a CSS transform and opacity transition. With `reducedMotion` the transition class is not applied. While a run exists, a small reopen button (`lab.openCode` label, already in the dictionary) is shown. The code text lives in `CodeStudio` state, so reopening keeps it (Requirement 1.5). `Esc` collapses the panel when a run exists. Spider decorations stay under the existing `data-spiders` convention and are hidden when `spiders` is off (Requirement 12.8).

**`AutopsyCard`** (Requirement 6). Props: `autopsy`, `subject`, `tone`, `anchor` (screen pixels from `CardAnchor`), `viewport`, `onGoToCode`, `onFixWithKiro`, `onProof`, `onClose`, `copyState`. It reuses the three text blocks of `CrashCard` (what, why, fix) and adds:

- section headings `card.evidence` (Observed Evidence) and `card.cause` (Probable Cause) so recorded facts stay apart from inference (Requirement 11.4). The "what" block is evidence, the "why" block is cause. For scan results the heading text says scan result, not runtime result (Requirement 8.9).
- three buttons with `card.goToCode`, `card.fixWithKiro`, `card.proof` labels.
- an `aria-live="polite"` region that announces the title when the card appears (Requirement 13.5). The region is mounted before the card content changes.
- clipboard failure: `navigator.clipboard.writeText` is wrapped in try/catch. On failure the card stays open and shows `card.copyFailed` (Requirement 6.10).
- position: `clampToViewport(anchor, measuredCardSize, viewport)` applied in a layout effect. A `ResizeObserver` re-measures the card.
- keyboard: it is a `role="dialog"` without focus trap. `Tab` order is close button, three actions. `Esc` closes. Focus indicator uses an `outline` style based on `var(--vv-accent)`.

"Proof" opens an inline panel inside the card. It lists the recorded trace events that concern the failing building (`enter`, `throw`, with the `t` value) and the failing source line, under the heading Observed Evidence. For a scan it lists the findings of the file.

`CrashCard.tsx` stays in the repository because `RaceStudio` may use it. Code Lab no longer renders it (Requirements 6.9, 6.11, 6.12).

**`CodeViewer`** (Requirement 7). Props: `source`, `line`, `title`, `onClose`. Renders `<pre>` rows from `tokenizeLines(source)`, each row with a gutter number and tokens. The failing row gets the same highlight style the editor uses today (`bg-[#D64218]/20 border-l-2`, but colors come from `theme.error`), `aria-current="true"` and `aria-label={t('viewer.failingLine', { n })}` (Requirements 7.9, 7.10). On mount it calls `scrollIntoView({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' })` on that row (Requirements 7.4, 7.11). Without a line, nothing is highlighted and the viewer starts at the top (Requirement 7.6). It has no input element, so it cannot accept edits (Requirement 7.3). `Esc` and the close button return to the scene (Requirement 7.8). For a scan the `source` is the selected file's content and `line` is the line of its first `error` finding (Requirement 7.7).

The source passed in is always the original text the user pasted, or the file content, never the instrumented code. Line numbers from the sandbox already match it because `instrument()` adds no newlines (Property 5).

**`LegendOverlay`** (Requirement 13.1, 13.2). A small `Legend_Button` (`legend.toggle` label) toggles a panel. The panel lists six states: not yet built, under construction, healthy, risky, collapsed, rebuilt and healed (`legend.rebuilt`, Requirement 13.9). Each row has a small inline SVG shape and a text label, so color is never the only cue. The healed row shows the sphere inside a ring, matching the halo marker in the scene. Static_Scan runs never show the healed row as active, but it stays listed. Scan runs use `legend.scan.*` wording (Requirement 8.9). The Legend is closed by default.

**`BuildingIndex`** (Requirements 8.8, 13.3, 13.4, 13.6). Three.js meshes cannot take keyboard focus. This component renders a visually hidden `<ul>` of `<button>`s, one per building that already exists. A button's `onFocus` and `onBlur` set `focusedId` in `CodeStudio`; `Enter` selects the building. Each button's accessible name includes the building's state text, so a healed building is announced with `state.healed`. The scene shows the label when `hoveredId === id || focusedId === id`. When neither holds, the label and construction stage name are hidden.

### Changes to existing 3D components

**`CityStage`** gets optional props:

```ts
interface ConstructionProps {
  specs: BuildingSpec[];                       // all buildings of the run (layout input)
  visuals: Map<string, BuildingVisual>;        // from sceneAt
  focus: SceneState['focus'];
  intro: IntroPose | null;
  labelFor: Set<string>;                       // ids whose label is visible (hover/focus/selected)
  failingId: string | null;
  onAnchor?: (p: { x: number; y: number; visible: boolean }) => void;
}
```

When `construction` is given, `CityStage` renders `specs` through `layoutCity` once (memoized on `specs`), and renders a `CodeBuilding` only if `visuals.get(id).status !== 'unbuilt'`. With zero specs it renders only the plot: fog, ground, grid, lights, atmosphere (Requirement 2.1). Theme colors come from `theme` (Requirement 2.3). When `construction` is absent, the current behavior is unchanged. Also guards the empty array when computing `flight` and `focus`.

`CardAnchor` (inside the `Canvas`) projects `[x, height + 0.9, z]` of the failing building with `useThree().camera` each frame and calls `onAnchor` only when the pixel position changes by 0.5 px or more, to avoid a React update per frame.

**`CodeBuilding`** gets an optional `visual?: BuildingVisual` and `showLabel?: boolean`:

- scaffold: a wireframe lattice (`EdgesGeometry` lines plus four corner poles, all `theme.warning`) that rises from 0 to full height during stage 1.
- floors: the body mesh scales on Y from the ground up during stage 2 (`scale.y = stageT`), with the facade texture repeat tied to the visible height.
- lights: emissive intensity ramps from 0 to the normal glow, and the style crown (cyber antenna, gothic spire, manor roof) pops in during stage 3. The lattice fades out at the end of this stage.
- cracks: a set of thin emissive line meshes in `theme.error`, laid over the facade, with opacity and count driven by `visual.crack`. They are shared by the three styles, so they render in `cyber`, `gothic` and `manor`.
- crumble: `visual.crumble` feeds the existing `crumble` prop, so the current fall-apart animation is reused. With `reducedMotion` the transforms are set directly to the final values, with no jitter and no lerp, and the crack overlay is static (Requirement 5.7).
- state beacon above the roof, so states differ by shape, not only by color: a sphere for healthy, a pyramid for risky, crossed bars for collapsed, and a sphere inside a flat torus halo for healed. Unbuilt buildings are not rendered at all. The beacon appears when the building reaches `built` or `healed`.
- health mapping: `CityStage` passes `CodeBuilding` its existing `health` prop from the visual state. `unbuilt` is not rendered, `building` maps to `idle`, `built` maps to `healthy` or `warning` by `worst`, `collapsing` and `collapsed` map to `error`, and `healed` maps to `healed`. `CodeBuilding` already colors `healed` with `theme.healed`, so no hex value is added.
- healed sweep: `CodeBuilding` already starts a ring sweep (`healClock`, `ringRef`, `theme.healed`) when `health` changes to `healed`, and hides it when `reducedMotion` is true. That code is reused as it is. Its effect on the rebuilt building is the Heal_Ring of Requirement 11.9.
- healed halo marker (new): while `health === 'healed'`, a flat torus in `theme.healed` hovers above the roof at `height + 0.45`. It is static, drawn in all three styles, and is not removed by `reducedMotion`. It is the "ring marker" of Requirements 12.16 and 13.7. In Reduced_Motion the sweep is skipped and the halo is the only ring.
- the label shows the stage name (`stage.scaffold`, `stage.floors`, `stage.lights` via `t()`) only while hovered or focused (Requirement 13.3). For a healed building the label shows `state.healed` instead, also only while hovered or focused (Requirement 13.8). For scans the sublabel reads `scan.state.*`, never "runtime" (Requirement 8.8).

The component gets all text through props. It does not call `t()` itself, because the existing `CodeBuilding` is a pure presentational component that receives strings from `CityStage`.

**`KiroLanternPumpkin`** gets two optional props:

- `intro?: { pos: V3; turn01: number } | null`. When set, the frame loop sets the target position to `pos` and the yaw to `atan2(camera.x - p.x, camera.z - p.z) + PI * turn01`, and skips all phase logic. The pumpkin face points along +Z locally, so a yaw toward the camera shows its face (this matches the existing `PREVIEW_HEALTHY` pose).
- `followTarget?: V3 | null`. In the `RUNNING` branch, when set, the target is this point (plus the existing bob) instead of a point on `flightCurve`. `CityStage` computes it from `SceneState.focus`: above the building being built, or above the district center during a `hop`.

The existing `COLLISION_CRUMBLING`, `FUEL_DEPLETED` and `HEALED` branches are reused without edits. `CodeStudio` computes the `phase` prop with `pumpkinPhaseOf` (see "Lab phase to Pumpkin phase"): `INTRO` uses `PREVIEW_HEALTHY` with `intro` set, `EXECUTING` uses `RUNNING`, the collapse of the failing building switches to `COLLISION_CRUMBLING` then `FUEL_DEPLETED`, and `DONE_OK` uses `HEALED`. In `HEALED` the lap follows `flightPoints`, which `CityStage` builds from the positions of the buildings in creation order (all positions are known from the layout), and the wink and sleep happen at `rest`. With `reducedMotion` the existing branch skips the lap and the wink and shows the sleep pose (Requirement 12.15). The pumpkin trail respects `reducedMotion` as today. The branch's hardcoded `#A3B18A` colors are existing code and are not migrated in this spec.

### Changes to `CodeStudio`

- State shrinks to: `loaded`, `labPhase`, `schedule`, `timeline`, `layout`, `tMs`, `selectedId`, `hoveredId`, `focusedId`, `panelOpen`, `viewer`, `legendOpen`, `cardState`, plus the ref `lastCollapsedRef` (D14). The `phase`, `progress` and `city` memo are removed. The existing blanket mapping `phase === 'HEALED' ? 'healed'` in the city memo, which marked every executed building as healed, is removed too: only the building with `spec.healed` is drawn healed.
- `startRun(source, opts?: { applyFix?: boolean })`: `++token`, clear `loaded`, `batcher.cancel()`, `setLabPhase('LOADING')`, then run or scan. All awaited steps check `token`. On success, and before the scene is cleared: `previousCollapsedId = opts.applyFix ? lastCollapsedRef.current : null; lastCollapsedRef.current = null` (D14). Then build timeline (passing `fixed: loaded.fixed` and `previousCollapsedId`), layout, schedule; set `labPhase = 'INTRO'`; collapse the panel. `applyFix()` calls `startRun(s.fixed, { applyFix: true })` with `fixed = true`. Every other entry (paste, sample, GitHub, ZIP, "Run again") passes no `applyFix`, so it clears the ref. "Run again" on a fixed run therefore ends with the regular healthy ending, because the id was consumed. Editing the source text changes neither the ref nor any building.
- Previous collapse capture: an effect sets `lastCollapsedRef.current = timeline.failingId` for a snippet run when `sceneAt(...).collapseDone` first becomes true. A run that is cancelled before that point leaves the ref `null`.
- Ending: when `tMs` reaches the end of the last schedule entry plus `HEALED_DELAY_MS`, `labPhase` becomes `DONE_OK` if `timeline.ending === 'ok'`, else `DONE_FAIL`. On `DONE_OK` the code calls `sfx.heal()` once. The existing healed pill (`lab.healed.fix`, `lab.healed.clean`, `lab.healed.noCollapse`, `lab.healed.cleanCity`) is shown at `DONE_OK` as today. When `timeline.healedId` is set, the pill uses `lab.healed.rebuilt` with the building's label.
- The Pumpkin `phase` prop is `pumpkinPhaseOf(labPhase, scene)`. `ScenePhase` is not extended.
- `useRunClock(schedule, token, reducedMotion)` is a small hook in `CodeStudio.tsx`: one `requestAnimationFrame` loop that sets `tMs = now - t0 - intro.totalMs`. `skipIntro()` moves `t0` back so `tMs = 0`. The loop stops when the token changes, on unmount, or when `done`.
- Cue events: a `useEffect` compares the previous and the current `SceneState` and calls `batcher.push` for status changes: a building enters `building` (`build-start`), enters `built` (`build-done`), enters `collapsing` (`collapse`), and when `labPhase` becomes `EXECUTING` (`execution-start`). `collapseDone` and the ok-run end do not trigger a cue.
- "Run again" calls `startRun` with the same source, so the scene is cleared and the intro plays again (Requirement 11.6).
- The failing building id is computed once: `explainRun(run, lang).buildingId` is passed as `opts.failingId`. `explainRun` is language-dependent only in its text, not in `buildingId`, so a language change does not rebuild the timeline.
- Autopsy: `cardState` is `'hidden' | 'open' | 'dismissed'`. It becomes `open` when `sceneAt(...).collapseDone` turns true for a snippet. For a scan it becomes `open` for the worst file (`rank()` as in `scanProject` today) when the whole schedule is done. Selecting any constructed building opens its card (Requirement 8.7). Closing sets `dismissed`; selecting the failing building again re-opens it (Requirement 6.8).
- Selecting an unbuilt building is impossible, because unbuilt buildings are not rendered and have no index button.
- `Landing.tsx`: the hero "Start dissecting" element changes from `<a href="#try">` to a `<button onClick={() => onOpenLab({ kind: 'paste' })}>`. In `CodeStudio`, `intent.kind === 'paste'` opens the panel on the Paste code tab and starts nothing (Requirement 1.3). Sample, GitHub and ZIP intents start a run at once, as they do now.

### New i18n keys

All keys go into both `en` and `tr` in `src/i18n.ts`. Turkish text uses proper characters. Engine-produced autopsy text stays in `explain.ts` and `copy.ts`, which already take `lang`. No new engine text is needed.

| Area | Keys |
|---|---|
| Panel tabs | `panel.tab.paste`, `panel.tab.github`, `panel.tab.zip`, `panel.tab.samples`, `panel.title`, `panel.reopen` |
| Intro | `intro.skip` |
| Stages | `stage.scaffold`, `stage.floors`, `stage.lights` |
| Building state labels | `state.unbuilt`, `state.building`, `state.healthy`, `state.risky`, `state.collapsed`, `state.healed`, `state.scan.healthy`, `state.scan.risky`, `state.scan.collapsed` |
| Healed ending | `lab.healed.rebuilt` (with `{name}`: the rebuilt function's name, left untranslated) |
| Autopsy card | `card.goToCode`, `card.fixWithKiro`, `card.proof`, `card.evidence`, `card.cause`, `card.copyFailed`, `card.copied`, `card.announce`, `card.scanNote`, `card.proofTitle`, `card.proofEmpty` |
| Viewer | `viewer.title`, `viewer.close`, `viewer.failingLine`, `viewer.region` |
| Legend | `legend.toggle`, `legend.title`, `legend.unbuilt`, `legend.building`, `legend.ok`, `legend.risk`, `legend.fell`, `legend.rebuilt`, `legend.scanNote` |
| Index | `index.label` |

`legend.healthy`, `legend.risky` and `legend.collapsed` already exist and keep their meaning for the landing page. The new `legend.ok`, `legend.risk`, `legend.fell` are used by the Code Lab legend, so the existing strings are not changed. `i18n.ts` exports `DICT` so the parity test (Property 13) can read both dictionaries. The existing `lab.tab.*` keys are not removed.

### Test tooling

`apps/web/package.json`:

```json
"scripts": { "test": "vitest run" },
"devDependencies": { "vitest": "^2.1.8", "fast-check": "^3.23.1" }
```

Root `package.json`: `"test:engine": "npm --workspace=apps/web run test"`.

`apps/web/vitest.config.ts` (separate from `vite.config.ts`, so the React plugin is not loaded):

```ts
import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    bail: 0,              // run every test even after a failure (Requirements 15.6, 15.7)
    passWithNoTests: false,
    reporters: ['default'],
  },
});
```

`vitest run` is the single-execution mode (no watch) and exits non-zero when a test fails. `apps/web/tsconfig.json` gets `"include": ["src", "test"]`, so `npm run build:web` type-checks the tests too. `test/helpers.ts` exports `RUNS = { numRuns: 100 }`, the shared fast-check arbitraries (traces, programs, file lists), and a `tag()` convention described in the Testing Strategy.

## Data Models

### Trace and run (existing, unchanged)

`TraceEvent { t: number; k: 'enter' | 'exit' | 'throw'; id: string }` and `SnippetRun { report, outcome, failure, events, logs, durationMs, executed }` from `engine/run.ts`. The new code reads `events`, `failure`, `report.functions`, `report.findings` and `outcome`. It never writes to them. `run.executed` is not used as input. A test checks that the timeline's creation order equals `executed` restricted to declared ids.

### Timeline, schedule, scene state

Defined above. Relations:

```mermaid
classDiagram
  class Timeline { mode; buildings; steps; ignored; failingId; healedId; ending }
  class BuildingSpec { id; kind; label; district; width; height; failing; worst; healed }
  class Step { kind; id; eventIndex }
  class Schedule { intro; entries; totalMs }
  class Entry { step; startMs; durMs; endsAt }
  class SceneState { buildings; focus; collapseStarted; collapseDone; done }
  class BuildingVisual { status; stage; stageT; crack; crumble }
  Timeline "1" o-- "*" BuildingSpec
  Timeline "1" o-- "*" Step
  Schedule "1" o-- "*" Entry
  Entry --> Step
  SceneState "1" o-- "*" BuildingVisual
```

Invariants:

- Every `build` step has exactly one `BuildingSpec` with the same id, and `buildings` is in creation order.
- A `collapse` step always refers to a building that has an earlier `build` step.
- Ids in `buildings` are unique.
- At most one building has `healed = true`, and `Timeline.healedId` equals its id (or is `null` when none has it).
- `healedId` is not `null` only if the run has outcome `ok`, `fixed` was true and `previousCollapsedId` was not null.
- A building with status `healed` in `sceneAt` has `spec.healed = true`.
- The timeline is JSON-safe input only: it is derived from JSON-safe data, so `buildSnippetTimeline(run)` and `buildSnippetTimeline(JSON.parse(JSON.stringify(run)))` are deeply equal (Property 10).

### Layout

`LayoutInput { id, district, width }` in, `Placed { id, district, width, x, z }` out. The footprint is a square of side `width + 0.35` centered on `(x, z)`.

### Cues

`CueEvent { type, atMs }`. `selectCues` returns `CueEvent[]` with one entry per group.

### Card state

```ts
/** Held in a ref in CodeStudio (D14). Not part of the timeline, and not persisted. */
type LastCollapsedRef = { current: string | null };
type CardState = 'hidden' | 'open' | 'dismissed';
type ViewerState = { source: string; line: number | null; title: string } | null;
```


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Redundancy review: the seventeen properties from the requirements were checked against the prework. The position-set check (2) does not imply the creation-order check (1). Stability (4) is not implied by non-overlap (3). The JSON round trip (10) is covered only there. The intro bound (15) and the reduced-motion bound (11) limit different parts of a run, so both stay. Each property keeps the Required or Optional marking from the requirements. Required properties become required test tasks. Optional properties become optional tasks marked with `*`.

### Property 1: Build order equals first-enter order (Required)

*For any* generated Trace and function list, the sequence of Building creations produced by `buildSnippetTimeline` equals the First_Enter_Order of the trace restricted to ids declared in `report.functions`, and no id is created twice.

**Validates: Requirements 4.1, 4.2, 4.3, 4.8**

### Property 2: No Building before its first enter (Optional)

*For any* generated Trace and any playback position k (an event index), the set of Buildings whose creation `eventIndex` is at most k equals the set of ids of non-ignored Enter_Events with index at most k. Declared functions that never appear in an Enter_Event are never in the set, and `classifyEvents` returns the same result for the same events and ids regardless of k.

**Validates: Requirements 2.2, 4.1, 4.4, 4.5, 4.11, 4.12**

### Property 3: No overlapping Footprints (Required)

*For any* Building list with 1 to 300 entries and arbitrary finite widths and district names, `layoutCity` assigns finite positions, no two Footprints overlap, and the returned radius is large enough to contain every Footprint.

**Validates: Requirements 9.1, 9.2, 9.6**

### Property 4: Layout stability (Required)

*For any* Building list, `layoutCity(list)` equals `layoutCity(list)` run again, Buildings of the same district are placed in one contiguous block, and the position of a Building is the same whichever playback state, health, height or crumble value it has (those values are not layout inputs).

**Validates: Requirements 9.3, 9.4, 9.5**

### Property 5: Instrumentation preserves line count (Required)

*For any* parseable generated program, the instrumented code has the same number of line breaks as the input source, and every original statement stays on its original line.

**Validates: Requirements 10.1, 10.2, 10.3**

### Property 6: Instrumentation is semantically hooked (Optional)

*For any* parseable generated program, the number of `__vv.enter(...)` call expressions in the parsed instrumented code equals the number of named functions found by `parseProgram`, and each named function body contains exactly one.

**Validates: Requirements 10.4**

### Property 7: District contiguity (Optional)

*For any* project file list, the order returned by `scanOrder` never returns to a District after leaving it.

**Validates: Requirements 8.2**

### Property 8: Scan order is a permutation (Optional)

*For any* project file list, the order returned by `scanOrder` is a permutation of the input files, and inside each District the files are sorted by path.

**Validates: Requirements 8.1**

### Property 9: Collapse timing (Required)

*For any* generated Trace with a failure (outcomes `error`, `loop`, `hang`, `unresponsive`, `assert`, `syntax`), no `build` entry in the schedule starts after the start of the Failing_Building's collapse, and the Failing_Building never reaches a later Construction_Stage after its collapse started.

**Validates: Requirements 5.1, 5.2, 5.3, 5.5, 5.8**

### Property 10: Replay determinism (Optional)

*For any* `SnippetRun` value, building the timeline and schedule twice, or building them from `JSON.parse(JSON.stringify(run))`, yields the same sequence of Building creations and collapses.

**Validates: Requirements 11.1, 11.2, 11.3**

### Property 11: Reduced-motion bound (Optional)

*For any* run (snippet timeline or scan timeline) with Reduced_Motion true, the computed schedule has a total duration of at most 5 seconds including the intro, the intro is at most 1.0 second with no fly-in travel, and `sceneAt` shows every started building in its final stage with no intermediate stage progress.

**Validates: Requirements 3.5, 12.4, 12.5**

### Property 12: Scan duration cap (Optional)

*For any* project file list, the computed schedule has a total duration of at most 30 seconds.

**Validates: Requirements 8.6**

### Property 13: i18n parity (Required)

*For any* key of the `en` dictionary, the `tr` dictionary has the same key, and every `{param}` placeholder in the `en` text appears in the `tr` text (and the reverse for keys of `tr`).

**Validates: Requirements 12.9, 12.10**

### Property 14: Anchor clamping (Optional)

*For any* anchor position, card size and viewport size, the clamped card box lies inside the viewport (or is centered on an axis where the card is larger than the viewport).

**Validates: Requirements 6.4, 6.5**

### Property 15: Intro duration bound (Optional)

*For any* requested intro durations with Reduced_Motion false, `makeIntroPlan` returns a plan whose total duration from run start to Execution_Start is at most 4 seconds and whose hold is between 0.8 and 1.5 seconds. For any tMs below zero, `sceneAt` reports no created Building.

**Validates: Requirements 3.2, 3.3, 3.4, 3.8**

### Property 16: SFX cue selection (Optional)

*For any* list of Cue_Events with timestamps, `selectCues` yields one cue per group of events within SFX_OVERLAP_WINDOW_MS, that cue has the type of the highest-priority event in the group (Collapse, then Execution_Start, then Building completes, then construction starts), and an event with no neighbor inside the window yields the cue of its own type.

**Validates: Requirements 12.12, 12.13, 12.14**

### Property 17: Healed state requires a fixed ok run (Optional)

*For any* `SnippetRun`, any `fixed` flag and any `previousCollapsedId` (null, the id of a building the run creates, or an id the run does not create), a building has `healed = true` in the timeline, and status `healed` at any playback time in `sceneAt`, only if `fixed` is true, the run outcome is `ok`, and the building's id equals `previousCollapsedId`. Moreover, at most one building is ever healed, a building is never `healed` before its `lights` stage has completed, and the result does not depend on any source text (`resolveHealedId` has no source parameter, so an edit without a run cannot change it). When all three conditions hold and the building's worst finding severity is not `error`, that building is `healed` once it is complete.

**Validates: Requirements 11.8, 11.10, 11.11, 11.13**

## Error Handling

| Situation | Handling |
|---|---|
| `runSnippet` rejects or the worker errors | Existing path: `busy` clears and the Input_Panel shows the error text from `errText`. The panel stays open and no intro starts. `labPhase` returns to `EMPTY`. |
| Sandbox timeout (`unresponsive`) with empty `events` | Timeline builds the top-level Building at the failure position and collapses it (Requirement 4.10). |
| Trace has `enter` events for ids outside `report.functions` | Marked as Ignored_Event. No Building is created. No error. |
| `failure.id` or the autopsy id names a function that never has an `enter` event | The failing building falls back to the top-level Building. |
| Run with `syntax` outcome | Top-level building is built and collapses at once (Requirement 5.8). The card text comes from the existing `explainRun` syntax branch. |
| GitHub rate limit, bad URL, not found, empty ZIP | Existing `SourceError` codes and `err.*` keys. The scene is not cleared until a new run actually has data, so the user keeps seeing the previous city while the panel shows the error. |
| New run while a run is playing | Token bump cancels the animation-frame loop and the `CueBatcher` window. Scene and card state reset before the next intro. |
| Clipboard write fails (permission, insecure context) | `try/catch` around `navigator.clipboard.writeText`. The card stays open and shows `card.copyFailed` in a `role="status"` line. |
| No failing line known | The Code_Viewer opens at line 1 with no highlight. |
| Project has zero findings of severity `error` | No collapse step. All buildings end healthy or risky. The card auto-open rule does not fire. |
| Layout input empty | `layoutCity([])` returns radius 4 and no placements, so the empty Plot renders without NaN. |
| WebGL context lost or unavailable | Not handled by this feature. The existing `Canvas` behavior applies. |
| Audio locked until a user gesture | `sfx` methods already return early when the context does not exist. `CueBatcher` still groups, and the play call is a no-op. |
| Apply fix run has outcome other than `ok` | `resolveHealedId` returns `null`. No building is healed, no `HEALED` Pumpkin phase and no Heal_Ring (Requirement 11.11). If the fixed run collapses, `lastCollapsedRef` takes the new failing building. |
| Apply fix with no earlier collapse (the ref is `null`, or there was no previous run) | `previousCollapsedId` is `null`, so the run ends with the regular healthy ending: Pumpkin `HEALED` ending, no Heal_Ring, no halo (Requirement 11.10). |
| Previous collapsed id is not created by the fixed run (renamed or removed function) | Same as above (D15). No building is healed. |
| Previous collapsed building is the top-level building (`__top`) | Handled like any other id. The fixed run is healed only if it creates `__top`, which happens for an `ok` run with no function entered. |
| Clipboard, viewer or card state when the run heals | An `ok` run has no Autopsy_Card, so nothing else changes. Selecting the healed building shows only its label. |
| Sound is off, or the audio context is locked, at `DONE_OK` | `sfx.heal()` and `sfx.wink()` return early. The visual ending still plays. |
| Reduced_Motion changes during the healed ending | The Pumpkin reads `reducedMotion` every frame and goes to the sleep pose. The halo is unaffected. A sweep already running ends within 1.6 s (existing `CodeBuilding` behavior). |
| Instrumented id contains U+2028 or U+2029 | The id string literal is escaped (`\u2028`, `\u2029`), so the line count does not change (Requirement 10.3). |
| `localStorage` settings missing a new field | No new setting is added, so `settings.tsx` needs no migration. |

If a gap in the requirements shows up during implementation (for example the Requirement 3.2 versus 3.5 conflict, resolved here as D8), this design can be revisited with the requirements step.

## Testing Strategy

### Why both unit and property tests

Property-based testing applies to the pure modules (timeline, layout, scan order, schedule, anchor, cue selection, instrumentation, i18n parity). It does not apply to rendering, layout of the React panels, WebGL scenes, theme colors or clipboard access. Those parts get example-based and manual checks, and no property tests.

### Property-based tests

Library: `fast-check` (not re-implemented), run through `vitest`. Rules:

- Each correctness property is one `fc.assert(fc.property(...), RUNS)` test, where `RUNS = { numRuns: 100 }` from `test/helpers.ts` (Requirement 15.3). Properties that are cheap may use a higher count, never a lower one.
- Each test carries a comment tag: `// Feature: cinematic-construction, Property N: <title>` (Requirement 15.4).
- All code under test is pure and runs in Node with no WebGL or browser (Requirement 15.5). `vitest.config.ts` uses `environment: 'node'`, so an accidental DOM import fails fast.

| File | Properties | Generators |
|---|---|---|
| `test/timeline.test.ts` | 1, 2, 9, 10, 17 | `arbRun`: declared function list (1 to 12 ids, some with `#2` suffixes), events built from random walks over those ids plus some foreign ids, outcome from the six failure outcomes or `ok`, `failure.id` that may be null, foreign or declared. For Property 17, `arbHealedInput` adds `fixed: fc.boolean()`, `previousCollapsedId` from `fc.oneof(fc.constant(null), fc.constantFrom(...createdIds), fc.string())` (a created id, a foreign id or null), and findings with `worst` severities including `error`. The test reads `Timeline.healedId`, every `BuildingSpec.healed`, and `sceneAt` at times sampled across the whole schedule. |
| `test/layout.test.ts` | 3, 4 | `arbBuildings`: 1 to 300 items, widths `fc.double({ min: 0.1, max: 6, noNaN: true })`, districts from a small alphabet plus long names |
| `test/scanOrder.test.ts` | 7, 8 | `arbPaths`: path segments including `src`, `lib`, `packages/x`, root files, and names like `a.ts` next to folder `a/` |
| `test/schedule.test.ts` | 11, 12, 15 | timelines from `arbRun` and `arbReports`, plus arbitrary requested intro durations (including negative, zero and very large values) |
| `test/instrument.test.ts` | 5, 6 | `arbProgram`: small JS programs assembled from templates (function declarations, arrow functions with expression and block bodies, class methods, async functions, loops, nested functions) joined with random blank lines and comments, and method names containing quotes, backslashes and U+2028 |
| `test/i18n.test.ts` | 13 | none (iterates over the exported `DICT`) |
| `test/anchor.test.ts` | 14 | anchors in and far outside the viewport, small viewports, cards larger than the viewport |
| `test/cues.test.ts` | 16 | lists of 0 to 40 cue events, times in a small range so overlaps are frequent |

Notes on specific tests:

- Property 1 and 2 use an independent oracle written in the test (a simple loop over the events with a `Set`), not the production function.
- Property 5 asserts both that `instrument(program).split('\n').length === program.code.split('\n').length` and that the line of each top-level statement is unchanged (found by parsing the instrumented output with `acorn`). `parseProgram` runs `sucrase`, so the test also checks that `program.code` has the same line count as the generated source.
- Property 6 parses the instrumented output and counts `CallExpression` nodes whose callee is `__vv.enter`, instead of searching the text, so string literals cannot give false counts.
- Property 10 compares timelines with `toEqual` after the JSON round trip. Generators avoid `undefined` fields, because `JSON.stringify` drops them.

### Unit tests (example based)

Kept short, in `test/*.test.ts` next to the property tests:

- `classifyEvents`: known id set, mixed events, empty events.
- `buildSnippetTimeline`: ok run with empty trace gives a single top-level building (4.9); failure outside a function (4.10); `syntax` outcome (5.8); declared but unused function has no building (4.4); the interrupted-build case (D5).
- `buildScanTimeline`: file with an `error` finding collapses and the next file is still built (D6); a hop step precedes each district (8.5).
- `sceneAt`: unbuilt before Execution_Start; stage order `scaffold` then `floors` then `lights`; crack appears at collapse start (5.4, 5.9, 5.10).
- `CueBatcher` with a fake clock: one cue for overlapping pushes; `cancel()` plays nothing (11.7).
- `resolveHealedId`: fixed ok run with a created previous id gives that id (11.8); no previous id gives `null` (11.10); `fixed = false` gives `null`; outcome `error` gives `null` (11.11); previous id not created gives `null`; `worst = 'error'` gives `null`.
- `buildSnippetTimeline` with healed input: the healed building has a `build` step with `healed: true` and a status `healed` only after its `lights` stage (11.8); other buildings of the same run are `built`, never `healed`; `Timeline.ending` is `ok` for `ok` runs.
- `sceneAt` with Reduced_Motion: the healed building reaches `healed` with no intermediate stage (12.4).
- `pumpkinPhaseOf`: table test for all six `LabPhase` values; `DONE_OK` gives `HEALED`, `DONE_FAIL` gives `FUEL_DEPLETED`, `EXECUTING` with and without collapse gives the three expected values.
- `lastCollapsedRef` lifecycle (extracted into a small pure reducer `nextLastCollapsed(prev, event)` so it can run in Node): collapse sets it, any non-apply-fix run start clears it, an apply-fix run start returns the previous value as the snapshot and clears it (D14).
- `tokenizeLines`: line count equals `source.split('\n').length`; joined tokens equal the source; multi-line comment and template literal.
- Clipboard: `AutopsyCard` copy action with a mocked `navigator.clipboard` that rejects (6.10). This test needs a DOM, so it is a manual check unless a DOM test environment is added later.

### Integration and smoke checks

- `npm run test:engine` runs all Vitest tests once, runs every test even after a failure, prints every failure, and exits non-zero if any failed (Requirements 15.2, 15.6, 15.7). Verify once by adding a temporary failing test.
- `npm run build:web` completes with no TypeScript errors. This also checks the `tr` dictionary against `StringKey` and the new tests against the types (Requirement 14.2).
- `npm run test:race` gives the same result as before (Requirement 14.3).
- Manual run-through in the browser, for each of the themes `midnight`, `bloodmoon`, `graveyard`, `toxic` and each of the building styles `cyber`, `gothic`, `manor`: intro, stages, collapse, card, viewer, legend. Repeat with Reduced Motion on, sound off and spiders off. Check keyboard-only use of the panel, the building index, the card and the viewer.
- Manual healed-ending check on a sample: run the buggy sample, wait for the collapse, select "Apply fix". Expect the intro, the rebuild of the collapsed building in the `healed` theme color, the ring sweep, the halo, the `state.healed` label on hover and focus, the Legend entry, then the Pumpkin's lap, wink and sleep. Repeat with Reduced Motion on (no sweep, no lap, halo and sleep pose only), with sound off (no chime, no wink sound), in both languages, in all four themes and all three building styles. Also check: a plain `ok` run (Pumpkin ending, no healed building), "Run again" after a fixed run (regular healthy ending), editing the source after a collapse then running it as plain code (no healed building).
- Manual `RaceStudio` check that its rendering and sounds are unchanged (Requirement 14.1). Confirm `ScenePhase` in `types.ts` is not edited.
