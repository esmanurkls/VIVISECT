# Implementation Plan: Cinematic Construction

## Overview

The design is written in TypeScript, so all tasks use TypeScript. Work runs in this order: test tooling, then the pure and Node-testable modules (each followed by its tests), then i18n keys, then the 3D scene, then the UI components, and last the `CodeStudio` integration. Pure modules live in `apps/web/src/engine/` and `apps/web/src/audio/cues.ts`. They import no React, Three.js, `window` or `settings`. Tests live in `apps/web/test/`.

Property tests 1, 3, 4, 5, 9 and 13 are required. All other property tests (2, 6, 7, 8, 10, 11, 12, 14, 15, 16, 17) are optional and marked with `*`. Every property test uses `RUNS = { numRuns: 100 }` from `test/helpers.ts` and carries the comment tag `// Feature: cinematic-construction, Property N: <title>`.

`RaceStudio.tsx`, `VivisectStage.tsx`, `ConduitPulses.tsx` and the `ScenePhase` type in `types.ts` must not be changed.

## Tasks

- [x] 1. Set up test tooling
  - [x] 1.1 Install Vitest and fast-check and add the test scripts
    - Add `vitest@^2.1.8` and `fast-check@^3.23.1` as dev dependencies in `apps/web/package.json` and add `"test": "vitest run"`
    - Create `apps/web/vitest.config.ts` with `environment: 'node'`, `include: ['test/**/*.test.ts']`, `bail: 0`, `passWithNoTests: false`
    - Add `"test:engine": "npm --workspace=apps/web run test"` to the root `package.json`
    - Add `test` to `include` in `apps/web/tsconfig.json`
    - _Requirements: 15.1, 15.2, 15.6, 15.7_

  - [x] 1.2 Create shared test helpers
    - Create `apps/web/test/helpers.ts` exporting `RUNS = { numRuns: 100 }`
    - Add the shared arbitraries: `arbRun` (declared functions, events, foreign ids, all outcomes, `failure.id`), `arbReports` (project file lists), `arbPaths`, `arbBuildings`
    - Add one smoke test in `apps/web/test/smoke.test.ts` that confirms the runner executes in Node
    - _Requirements: 15.2, 15.3, 15.4, 15.5_

- [x] 2. Implement the pure City_Layout
  - [x] 2.1 Create `engine/layout.ts`
    - Move `layoutCity` out of `three/CityStage.tsx` and re-export it from `CityStage.tsx` so `Landing.tsx` and `demoCity.ts` still compile
    - Input is only `{ id, district, width }`. Add `footprintOf`, `footprintsOverlap`, `PLINTH_PAD = 0.35`
    - Use `cell = max(2.0, widestFootprint + 0.15)`, tie-break equal blocks by district name, return `{ placed: [], radius: 4 }` for empty input
    - `radius` must contain every Footprint corner
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6_

  - [x] 2.2 Write property test for non-overlapping Footprints
    - Create `apps/web/test/layout.nooverlap.test.ts`
    - **Property 3: No overlapping Footprints**
    - **Validates: Requirements 9.1, 9.2, 9.6**

  - [x] 2.3 Write property test for layout stability
    - Create `apps/web/test/layout.stability.test.ts`
    - **Property 4: Layout stability**
    - **Validates: Requirements 9.3, 9.4, 9.5**

- [x] 3. Implement scan ordering
  - [x] 3.1 Create `engine/scanOrder.ts`
    - Export `scanOrder(files, districtOf)`: sort by path with code-unit comparison, group by district in order of first appearance, keep path order inside a district
    - _Requirements: 8.1, 8.2_

  - [ ]* 3.2 Write property test for district contiguity
    - Create `apps/web/test/scanOrder.contiguity.test.ts`
    - **Property 7: District contiguity**
    - **Validates: Requirements 8.2**

  - [ ]* 3.3 Write property test for scan order permutation
    - Create `apps/web/test/scanOrder.permutation.test.ts`
    - **Property 8: Scan order is a permutation**
    - **Validates: Requirements 8.1**

- [x] 4. Implement the timeline
  - [x] 4.1 Create `engine/timeline.ts` types and event classification
    - Export `TOP_ID`, `BuildingKind`, `BuildingSpec`, `Step`, `Timeline`
    - Implement `classifyEvents(events, functionIds)`: an `enter` event is ignored when its id is not in `functionIds`. The result depends only on events and ids
    - _Requirements: 4.5, 4.11, 4.12, 11.1_

  - [x] 4.2 Implement `buildSnippetTimeline`, `resolveHealedId` and `nextLastCollapsed`
    - Create buildings in first-enter order restricted to declared ids, with sizes from the existing `CodeStudio` formulas
    - Choose the Failing_Building per D7, place the collapse at the first `throw` (or after the last event), truncate later builds, apply the interrupt rule (D5)
    - Handle `ok` with an empty trace (single top-level building), failure outside a function, and `syntax` (top-level building collapses at once)
    - Implement `resolveHealedId` (D15) with no source parameter, set `healed` on the spec and step, set `Timeline.ending`
    - Implement the pure reducer `nextLastCollapsed(prev, event)` for D14
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.8, 4.9, 4.10, 5.1, 5.2, 5.3, 5.5, 5.8, 11.1, 11.8, 11.10, 11.11, 11.13, 11.14_

  - [x] 4.3 Implement `buildScanTimeline`
    - Emit one `hop` step per district, then one `build` step per file in `scanOrder`
    - A file with an `error` finding is `failing` and gets a `collapse` step right after its build, and later files are still built (D6)
    - Set `healedId = null`, and `ending = 'ok'` when no file has an `error` finding (D17)
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 5.14, 5.15, 11.1_

  - [x] 4.4 Write property test for build order
    - Create `apps/web/test/timeline.order.test.ts` using an independent oracle (loop over events with a `Set`)
    - **Property 1: Build order equals first-enter order**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.8**

  - [ ]* 4.5 Write property test for no building before its first enter
    - Create `apps/web/test/timeline.prefix.test.ts`
    - **Property 2: No Building before its first enter**
    - **Validates: Requirements 2.2, 4.1, 4.4, 4.5, 4.11, 4.12**

  - [x] 4.6 Write unit tests for timelines
    - Create `apps/web/test/timeline.unit.test.ts`
    - Cover `classifyEvents`, `ok` run with empty trace, failure outside a function, `syntax` outcome, declared-but-unused function, the interrupted-build case, scan collapse followed by further builds, a `hop` before each district
    - Cover `resolveHealedId`: fixed ok run with a created id, no previous id, `fixed = false`, outcome `error`, id not created, `worst = 'error'`
    - Cover the `nextLastCollapsed` lifecycle
    - _Requirements: 4.4, 4.9, 4.10, 5.8, 8.3, 11.8, 11.10, 11.11, 11.14_

- [x] 5. Implement the schedule and scene state
  - [x] 5.1 Create `engine/schedule.ts` intro plan and `buildSchedule`
    - Export the constants (`INTRO_MAX_MS`, `HOLD_MIN_MS`, `HOLD_MAX_MS`, `REDUCED_INTRO_MS`, `REDUCED_RUN_MAX_MS`, `SCAN_RUN_MAX_MS`, `STAGE_NAMES`, `INTERRUPT_AT`, `HEALED_DELAY_MS`) and the `Entry` and `Schedule` types
    - Implement `makeIntroPlan` (hold clamped to 800-1500 ms, total at most 4000 ms, reduced plan of 600 ms with no fly-in)
    - Implement `buildSchedule` with the nominal durations and `fitToBudget` (reduced budget 5 s, scan budget 30 s)
    - _Requirements: 3.2, 3.5, 3.8, 8.6, 12.5_

  - [x] 5.2 Implement `sceneAt`, `introPoseAt`, `LabPhase` and `pumpkinPhaseOf`
    - `sceneAt` returns per-building status, stage, stageT, crack and crumble, plus focus, `collapseStarted`, `collapseDone`, `done`. A negative `tMs` yields no created building
    - An interrupted building keeps its stage. The `healed` status appears only for a spec with `healed = true`, after its `lights` stage completes
    - In Reduced_Motion every started building shows its final stage directly
    - Implement `pumpkinPhaseOf` (type-only import of `ScenePhase`) and `introPoseAt`
    - _Requirements: 3.3, 3.4, 4.6, 5.1, 5.2, 5.4, 5.9, 5.10, 5.11, 5.12, 5.13, 11.8, 11.9, 12.4_

  - [x] 5.3 Write property test for collapse timing
    - Create `apps/web/test/schedule.collapse.test.ts`
    - **Property 9: Collapse timing**
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.5, 5.8**

  - [ ]* 5.4 Write property test for replay determinism
    - Create `apps/web/test/schedule.replay.test.ts` (includes the `JSON.parse(JSON.stringify(run))` round trip)
    - **Property 10: Replay determinism**
    - **Validates: Requirements 11.1, 11.2, 11.3**

  - [ ]* 5.5 Write property test for the reduced-motion bound
    - Create `apps/web/test/schedule.reduced.test.ts`
    - **Property 11: Reduced-motion bound**
    - **Validates: Requirements 3.5, 12.4, 12.5**

  - [ ]* 5.6 Write property test for the scan duration cap
    - Create `apps/web/test/schedule.scan.test.ts`
    - **Property 12: Scan duration cap**
    - **Validates: Requirements 8.6**

  - [ ]* 5.7 Write property test for the intro duration bound
    - Create `apps/web/test/schedule.intro.test.ts`
    - **Property 15: Intro duration bound**
    - **Validates: Requirements 3.2, 3.3, 3.4, 3.8**

  - [ ]* 5.8 Write property test for healed state
    - Create `apps/web/test/schedule.healed.test.ts` (samples `sceneAt` across the whole schedule)
    - **Property 17: Healed state requires a fixed ok run**
    - **Validates: Requirements 11.8, 11.10, 11.11, 11.13**

  - [x] 5.9 Write unit tests for `sceneAt` and `pumpkinPhaseOf`
    - Create `apps/web/test/schedule.unit.test.ts`
    - Cover: unbuilt before Execution_Start, stage order, crack at collapse start, reduced-motion final state, healed building reaches `healed` only after `lights`, other buildings never `healed`
    - Table test of `pumpkinPhaseOf` for all six `LabPhase` values
    - _Requirements: 3.4, 4.6, 5.4, 5.9, 5.10, 5.12, 11.8, 12.4_

- [x] 6. Implement anchor clamping
  - [x] 6.1 Create `engine/anchor.ts`
    - Export `clampToViewport(anchor, card, viewport, margin?)`. The card center is clamped so the card stays inside the viewport. If the card is larger than the viewport on an axis, center it on that axis
    - _Requirements: 6.4, 6.5_

  - [ ]* 6.2 Write property test for anchor clamping
    - Create `apps/web/test/anchor.test.ts`
    - **Property 14: Anchor clamping**
    - **Validates: Requirements 6.4, 6.5**

- [x] 7. Implement the code highlighter
  - [x] 7.1 Create `engine/highlight.ts`
    - Export `tokenizeLines(source)`: regex scanner with state for block comments and multi-line template literals, token kinds `kw`, `str`, `num`, `com`, `plain`
    - _Requirements: 7.2, 7.5_

  - [x] 7.2 Write unit tests for the highlighter
    - Create `apps/web/test/highlight.test.ts`
    - Line count equals `source.split('\n').length`, joined tokens equal the source, multi-line comment and template literal
    - _Requirements: 7.2, 7.5_

- [x] 8. Implement SFX cue selection
  - [x] 8.1 Create `audio/cues.ts`
    - Export `SFX_OVERLAP_WINDOW_MS = 150`, `CueType`, `CUE_PRIORITY`, `CueEvent`, `selectCues`
    - Implement `CueBatcher` taking `play`, `now`, `setTimer`, `clearTimer`, with `push` and `cancel`
    - _Requirements: 12.7, 12.12, 12.13, 12.14, 11.7_

  - [ ]* 8.2 Write property test for cue selection
    - Create `apps/web/test/cues.property.test.ts`
    - **Property 16: SFX cue selection**
    - **Validates: Requirements 12.12, 12.13, 12.14**

  - [x] 8.3 Write unit tests for `CueBatcher`
    - Create `apps/web/test/cues.test.ts` with a fake clock: overlapping pushes give one cue, a lone push gives its own cue, `cancel()` plays nothing
    - _Requirements: 11.7, 12.12, 12.14_

  - [x] 8.4 Add new cue methods to `audio/sfx.ts`
    - Add `buildStart()`, `buildDone()` and `executionStart()`, each with the existing `enabled` guard. The collapse cue reuses `crash()`
    - _Requirements: 12.6, 12.7_

- [x] 9. Make the Instrumenter escape line separators
  - [x] 9.1 Escape U+2028 and U+2029 in ids in `engine/instrument.ts`
    - Emit ids as escaped string literals (`\u2028`, `\u2029`, quotes, backslashes) so no line break is added. Keep one enter hook per named function
    - _Requirements: 10.1, 10.2, 10.3, 10.4_

  - [x] 9.2 Write property test for line-count preservation
    - Create `apps/web/test/instrument.lines.test.ts` with an `arbProgram` generator (functions, arrows, class methods, async, loops, nested, names with quotes, backslashes and U+2028)
    - Assert equal line counts and unchanged statement lines (parse the output with `acorn`)
    - **Property 5: Instrumentation preserves line count**
    - **Validates: Requirements 10.1, 10.2, 10.3**

  - [ ]* 9.3 Write property test for enter hooks
    - Create `apps/web/test/instrument.hooks.test.ts` counting `__vv.enter` `CallExpression` nodes in the parsed output
    - **Property 6: Instrumentation is semantically hooked**
    - **Validates: Requirements 10.4**

- [x] 10. Export the i18n dictionaries
  - Export `DICT` (with `en` and `tr`) from `apps/web/src/i18n.ts` so tests can read both dictionaries. Do not change existing behavior or keys
  - _Requirements: 12.10_

- [x] 11. Checkpoint - Pure modules
  - Run `npm run test:engine`. Ensure all tests pass, ask the user if questions arise.

- [x] 12. Add i18n keys
  - [x] 12.1 Add all new keys to `en` and `tr` in `src/i18n.ts`
    - Panel (`panel.*`), `intro.skip`, `stage.*`, `state.*` including `state.scan.*`, `lab.healed.rebuilt` (with `{name}`), `card.*`, `viewer.*`, `legend.*` (`legend.toggle`, `legend.title`, `legend.unbuilt`, `legend.building`, `legend.ok`, `legend.risk`, `legend.fell`, `legend.rebuilt`, `legend.scanNote`), `index.label`
    - Use proper Turkish characters. Do not rename or remove existing keys
    - _Requirements: 3.7, 8.8, 8.9, 12.9, 12.10, 12.11, 13.1, 13.3, 13.7, 13.8, 13.9_

  - [x] 12.2 Write property test for i18n parity
    - Create `apps/web/test/i18n.test.ts` iterating over `DICT`; every `en` key exists in `tr` and the reverse, and every `{param}` placeholder matches
    - **Property 13: i18n parity**
    - **Validates: Requirements 12.9, 12.10**

- [x] 13. Build the 3D scene components
  - [x] 13.1 Extend `three/CodeBuilding.tsx`
    - Add optional `visual?: BuildingVisual` and `showLabel?: boolean`, with no behavior change when absent
    - Render scaffold lattice, floors rising from the ground, lights ramp with the style crown, in `cyber`, `gothic` and `manor`
    - Render crack overlay (`theme.error`) driven by `visual.crack`, and feed `visual.crumble` into the existing crumble. In Reduced_Motion use a static crack overlay and the final collapsed model
    - Add the state beacon (sphere, pyramid, crossed bars) and the healed halo torus (`theme.healed`, always present in the Healed_State). Reuse the existing heal-ring sweep, skipped in Reduced_Motion
    - Show the stage name or `state.healed` label only while `showLabel` is true. Take all text through props. No hardcoded hex values in new code
    - _Requirements: 4.6, 5.4, 5.6, 5.7, 5.9, 5.10, 11.9, 12.1, 12.2, 12.3, 12.4, 12.16, 13.2, 13.3, 13.6, 13.7, 13.8_

  - [x] 13.2 Extend `three/KiroLanternPumpkin.tsx`
    - Add optional `intro` (`{ pos, turn01 }`) and `followTarget` props. With `intro` set, skip phase logic and set yaw relative to the real camera position
    - With `followTarget` set, use it in the `RUNNING` branch. Leave the `COLLISION_CRUMBLING`, `FUEL_DEPLETED` and `HEALED` branches unchanged, and keep `RaceStudio` behavior identical when the props are absent
    - _Requirements: 3.1, 3.2, 4.7, 5.11, 5.12, 12.15, 14.1_

  - [x] 13.3 Create `three/CardAnchor.tsx`
    - Project the point above the failing building to screen pixels each frame and call `onAnchor` only when the position changes by 0.5 px or more
    - _Requirements: 6.1, 6.4_

  - [x] 13.4 Extend `three/CityStage.tsx` with construction props
    - Add the optional `ConstructionProps` (`specs`, `visuals`, `focus`, `intro`, `labelFor`, `failingId`, `onAnchor`). Compute the layout once from `specs`, render a `CodeBuilding` only when its status is not `unbuilt`, and map status to `health` as in the design
    - With zero specs render only the empty Plot (fog, ground, grid, lights, `Atmosphere`) using theme colors. Guard empty arrays for flight and focus
    - Compute `anchors` for the intro pose, `followTarget` from `focus`, and `flightPoints` from building positions in creation order. Mount `CardAnchor`
    - Keep behavior unchanged when `construction` is absent
    - _Requirements: 2.1, 2.2, 2.3, 4.1, 4.7, 5.3, 8.5, 9.3, 12.1, 12.3, 14.1_

- [x] 14. Build the UI components
  - [x] 14.1 Create `components/InputPanel.tsx`
    - Centered panel with a WAI-ARIA tablist (Paste code, GitHub URL, ZIP, Samples), arrow-key navigation, collapse transition (none in Reduced_Motion), reopen button, `Esc` to collapse, visible focus indicator, spider decorations hidden when `spiders` is off
    - All text through `t()`
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.6, 1.7, 12.8, 12.9, 13.4_

  - [x] 14.2 Create `components/AutopsyCard.tsx`
    - Title, what (Observed Evidence), why (Probable Cause), fix, buttons "Go to code", "Fix with Kiro" and "Proof", close control
    - Position with `clampToViewport` and a `ResizeObserver`. Mount an `aria-live="polite"` region announcing the title. Copy the Kiro_Fix_Prompt in a try/catch, with `card.copied` and `card.copyFailed` messages and the card staying open on failure
    - The Proof view lists recorded `enter` and `throw` events and the failing line (for scans, the file findings), labeled Observed Evidence. Scan results use scan wording. Not placed at the CrashCard position
    - _Requirements: 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 8.9, 11.4, 12.8, 12.9, 12.11, 13.4, 13.5_

  - [x] 14.3 Create `components/CodeViewer.tsx`
    - Read-only rows from `tokenizeLines`, gutter line numbers from the original source, highlighted failing row with `aria-current` and `aria-label` from `t()`, `scrollIntoView` (instant in Reduced_Motion), no highlight and start at line 1 when no line is known, `Esc` and close control
    - Highlight color comes from `theme.error`. For scans, show the selected file at its first error line
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11, 12.1, 13.4_

  - [x] 14.4 Create `components/LegendOverlay.tsx`
    - Legend_Button plus a Legend hidden by default listing not yet built, under construction, healthy, risky, collapsed, and rebuilt and healed, each with an inline SVG shape and a text label. Use scan wording for scan runs
    - _Requirements: 8.9, 12.9, 13.1, 13.2, 13.9_

  - [x] 14.5 Create `components/BuildingIndex.tsx`
    - Visually hidden list of buttons, one per existing building, with state text in the accessible name. `onFocus` and `onBlur` report the focused id, `Enter` selects. Unbuilt buildings have no button
    - _Requirements: 8.7, 8.8, 13.3, 13.4, 13.6, 13.8_

  - [x] 14.6 Update `components/Landing.tsx` hero button
    - Change "Start dissecting" from `<a href="#try">` to a `<button>` that calls `onOpenLab({ kind: 'paste' })`
    - _Requirements: 1.3_

- [x] 15. Checkpoint - Scene and UI components
  - Run `npm run build:web` and `npm run test:engine`. Ensure all tests pass, ask the user if questions arise.

- [ ] 16. Integrate everything in `CodeStudio`
  - [ ] 16.1 Replace the phase and progress driver with a single playback clock
    - Remove `phase`, `progress` and the `city` memo. Add `labPhase`, `timeline`, `schedule`, `tMs` and a run token
    - Implement `startRun`: bump the token, clear the scene, run or scan, build the timeline, layout and schedule, enter `INTRO`, collapse the Input_Panel. Add `useRunClock` (one `requestAnimationFrame` loop guarded by the token) and `skipIntro`
    - Cancel the clock and cue window when a new run starts and on unmount. Pass `sceneAt` output, the layout and `pumpkinPhaseOf` to `CityStage` and the Pumpkin. Mount `InputPanel`. "Run again" replays from the empty Plot
    - _Requirements: 1.4, 1.5, 2.4, 3.3, 3.4, 3.6, 3.7, 4.8, 9.3, 11.1, 11.6, 11.7, 12.4_

  - [ ] 16.2 Add cues, endings, healed flow and last-collapsed tracking
    - Create a `CueBatcher` and push on status changes (`build-start`, `build-done`, `collapse`) and when the phase becomes `EXECUTING`
    - After the last entry plus `HEALED_DELAY_MS`, set `DONE_OK` or `DONE_FAIL` from `timeline.ending`, call `sfx.heal()` once on `DONE_OK`, and show the healed pills (`lab.healed.rebuilt` when `healedId` is set)
    - Add `lastCollapsedRef` per D14: set when a snippet failing building finishes collapsing, snapshot and clear at each new run, with `applyFix` consuming it. Pass `fixed` and `previousCollapsedId` to `buildSnippetTimeline`. Remove the blanket healed mapping. Pass `explainRun(...).buildingId` as `failingId`
    - _Requirements: 5.11, 5.12, 5.13, 11.5, 11.8, 11.10, 11.11, 11.12, 11.13, 11.14, 11.15, 12.6, 12.7_

  - [ ] 16.3 Wire the Autopsy_Card, Code_Viewer, Legend, BuildingIndex and CrashCard hiding
    - Manage `cardState` (`hidden`, `open`, `dismissed`), opening it when `collapseDone` turns true and re-opening it when the failing building is selected again. Render `AutopsyCard` from the `CardAnchor` position and stop rendering `CrashCard` in the Code_Lab
    - Wire "Go to code" to `CodeViewer`, "Fix with Kiro" to the prompt copy, "Proof" to the evidence view
    - Mount `LegendOverlay` and `BuildingIndex` and track hovered, focused and selected ids to show labels on demand only
    - Handle `intent.kind === 'paste'` by opening the Paste code tab without starting a run
    - _Requirements: 1.3, 6.1, 6.6, 6.7, 6.8, 6.9, 6.11, 6.12, 7.1, 7.8, 8.7, 13.1, 13.3, 13.6_

  - [ ] 16.4 Wire Static_Scan playback
    - For GitHub and ZIP runs, build the scan timeline, play districts in order with the Pumpkin flying to each district, collapse files with `error` findings, open the card for the worst file at the end, and open the selected file in the viewer at its first error line
    - Scan wording for labels, card and legend. A scan with no `error` finding plays the healed ending with no Healed_State building
    - _Requirements: 5.14, 5.15, 7.7, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9_

- [ ] 17. Final checkpoint - Verify everything
  - Run `npm run test:engine`, `npm run build:web` and `npm run test:race`. Confirm `test:race` gives the same result as before, and that `RaceStudio.tsx`, `VivisectStage.tsx`, `ConduitPulses.tsx` and `ScenePhase` in `types.ts` have no diff. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 14.1, 14.2, 14.3, 15.2, 15.6, 15.7_

## Notes

- Tasks marked with `*` are optional property tests and can be skipped for a faster MVP. Properties 1, 3, 4, 5, 9 and 13 are required.
- Each task references specific requirements for traceability.
- Property tests are split into one file per property so tasks in the same wave never write to the same file.
- Checkpoints ensure incremental validation.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2.1", "3.1", "4.1", "6.1", "7.1", "8.1", "9.1", "10"] },
    { "id": 3, "tasks": ["2.2", "2.3", "3.2", "3.3", "4.2", "5.1", "6.2", "7.2", "8.2", "8.3", "8.4", "9.2", "9.3"] },
    { "id": 4, "tasks": ["4.3", "5.2"] },
    { "id": 5, "tasks": ["4.4", "4.5", "4.6", "5.3", "5.4", "5.5", "5.6", "5.7", "5.8", "5.9"] },
    { "id": 6, "tasks": ["11"] },
    { "id": 7, "tasks": ["12.1", "13.1", "13.2", "13.3"] },
    { "id": 8, "tasks": ["12.2", "13.4", "14.1", "14.2", "14.3", "14.4", "14.5", "14.6"] },
    { "id": 9, "tasks": ["15"] },
    { "id": 10, "tasks": ["16.1"] },
    { "id": 11, "tasks": ["16.2"] },
    { "id": 12, "tasks": ["16.3"] },
    { "id": 13, "tasks": ["16.4"] },
    { "id": 14, "tasks": ["17"] }
  ]
}
```
