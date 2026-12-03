# Requirements Document

## Introduction

The Code Lab (`apps/web/src/components/CodeStudio.tsx`, `apps/web/src/three/CityStage.tsx`) currently renders every building before the code runs, and hides the code input behind a small `</>` button. This feature turns a Code Lab run into a cinematic construction scene. The input becomes a large, centered panel. The scene starts as an empty foggy plot. The Kiro-Lantern pumpkin flies in, faces the camera, turns away, and that turn starts execution. Buildings then rise in the order in which functions are first entered in the runtime trace (snippets) or in scan order (GitHub and ZIP projects). A failing building cracks and collapses while it is still being built. An autopsy card anchored above the ruin offers "Go to code", "Fix with Kiro" and "Proof". "Go to code" opens a read-only, syntax-highlighted code viewer at the failing line.

Out of scope: the flagship race case (`RaceStudio.tsx`) and its components. Existing hardcoded colors outside the new code are not migrated. Existing engine and scene code is changed only where this feature requires it.

The on-screen text is kept minimal: Building labels and the Legend appear only on demand (hover, keyboard focus, or a Legend toggle button). Running a regression test as proof of a fix is out of scope for this spec and will come in a separate spec.

Truthfulness: playback replays the recorded `SnippetRun.events` or the static scan result. The scene never invents events that the trace does not contain.

## Glossary

- **Code_Lab**: The Code Lab view implemented by `CodeStudio.tsx` and its 3D scene.
- **Input_Panel**: The large, centered panel with the tabs Paste code, GitHub URL, ZIP and Samples.
- **Scene**: The 3D city rendered by `CityStage.tsx` and related components in `apps/web/src/three/`.
- **Plot**: The empty, foggy ground area on which buildings are constructed.
- **Pumpkin**: The Kiro-Lantern jack-o'-lantern rendered by `KiroLanternPumpkin.tsx`.
- **Intro_Sequence**: The Pumpkin fly-in, the pause facing the camera, and the turn away from the camera.
- **Execution_Start**: The moment at which the Pumpkin's back faces the camera at the end of the turn. Event playback begins at this moment.
- **Trace**: The ordered `SnippetRun.events` array (`enter`, `exit`, `throw` events) recorded by the Sandbox.
- **Sandbox**: The Web Worker execution environment (`runner.worker.ts`).
- **Enter_Event**: A Trace event with `k = 'enter'`.
- **First_Enter_Order**: The list of distinct function ids ordered by the position of each id's first Enter_Event in the Trace. It equals `SnippetRun.executed`.
- **Building**: A 3D structure representing one function (snippet runs) or one file (project scans).
- **Construction_Stage**: One of `scaffold`, `floors`, `lights`, in that order, which a Building passes through while rising.
- **Collapse**: The sequence in which a Building cracks and falls apart.
- **Failing_Building**: The Building whose function raised the run failure (`SnippetRun.failure.id`), the top-level Building when the failure is outside any function, or a file Building with at least one finding of severity `error` in a project scan.
- **Static_Scan**: Analysis of a GitHub repository or ZIP archive through `engine/analyze.ts` and `engine/sources.ts`, without execution.
- **District**: A group of file Buildings sharing a directory, as returned by `districtOf()` in `engine/sources.ts`.
- **Scan_Order**: The order of project files sorted by path, grouped by District.
- **City_Layout**: The function `layoutCity()` that assigns each Building a position and footprint.
- **Footprint**: The axis-aligned rectangle on the ground occupied by a Building, derived from its width and its layout placement.
- **Autopsy_Card**: The card anchored in 3D space above the Failing_Building, showing title, what, why, fix, and three action buttons.
- **Code_Viewer**: The in-app, read-only, syntax-highlighted source viewer.
- **Instrumenter**: The function `instrument()` in `engine/instrument.ts`.
- **Settings**: The persisted values in `useSettings()`: `themeId`, `buildingStyle`, `sound`, `spiders`, `reducedMotion`, `lang`.
- **Legend**: The overlay explaining Building states (not yet built, under construction, healthy, risky, collapsed) by shape or text as well as color. The Legend is hidden by default and is opened and closed with the Legend_Button.
- **Legend_Button**: The small button, with an accessible label provided through `t()`, that toggles the Legend.
- **Test_Runner**: Vitest, together with the fast-check property-based testing library, installed in `apps/web`.
- **Reduced_Motion**: The state in which `Settings.reducedMotion` is true.
- **SFX**: The sound-effect module `audio/sfx.ts` and `audio/usePhaseSounds.ts`.
- **Kiro_Fix_Prompt**: The text produced by `kiroPrompt()` in `engine/copy.ts`.
- **CrashCard**: The existing `CrashCard.tsx` panel, fixed at the bottom of the Code_Lab.
- **SFX_OVERLAP_WINDOW_MS**: The named constant with the value 150 (milliseconds). It is the length of the window in which cue-triggering events count as overlapping.
- **Cue_Event**: One of the four SFX trigger event types: construction start, Building completes, Collapse, Execution_Start.
- **Ignored_Event**: An Enter_Event whose id is not in `SnippetRun.report.functions`.
- **Healed_Ending**: The final Code_Lab phase of a run whose outcome is `ok`, mapped to the HEALED behaviour already implemented in `KiroLanternPumpkin.tsx`: the Pumpkin's victory lap, wink and sleep.
- **Sleeping_Pose**: The final pose of the Pumpkin at the end of the Healed_Ending, with eyes closed.
- **Apply_Fix_Run**: A run started by "Apply fix" on a built-in sample, with `fixed = true`.
- **Previous_Collapsed_Building**: The Failing_Building that collapsed in the run immediately before the current run.
- **Heal_Ring**: The existing ring sweep that the Scene plays around a rebuilt Building.
- **Healed_State**: The Building state of a rebuilt Previous_Collapsed_Building after an Apply_Fix_Run with outcome `ok`, shown in the `healed` color of the active theme together with the Heal_Ring and a healed marker.

## Requirements

### Requirement 1: Prominent Input Panel

**User Story:** As a visitor, I want a large, centered input when the Code Lab opens, so that I can start a run without searching for a hidden button.

#### Acceptance Criteria

1. WHEN the Code_Lab opens without a run in progress, THE Code_Lab SHALL display the Input_Panel centered horizontally and vertically over the Scene.
2. THE Input_Panel SHALL provide four tabs labeled Paste code, GitHub URL, ZIP and Samples.
3. WHEN the user selects the "Start dissecting" button on the landing page, THE Landing SHALL open the Code_Lab with the Input_Panel visible and no run started.
4. WHEN the user starts a run from any Input_Panel tab, THE Code_Lab SHALL collapse the Input_Panel out of the viewport and keep a control that reopens the Input_Panel.
5. WHEN the user selects the reopen control, THE Code_Lab SHALL display the Input_Panel again without discarding the current source text.
6. WHILE the Input_Panel is visible, THE Scene SHALL display the empty Plot behind the Input_Panel.
7. WHILE Reduced_Motion is true, THE Code_Lab SHALL collapse the Input_Panel without an animated transition.

### Requirement 2: Empty Plot at Start

**User Story:** As a user, I want the scene to start as an empty foggy plot, so that the city visibly grows from nothing as the code runs.

#### Acceptance Criteria

1. WHEN the Code_Lab opens, THE Scene SHALL render the Plot with fog and zero Buildings.
2. WHEN a run starts, THE Scene SHALL render zero Buildings until the first Building's construction begins.
3. THE Scene SHALL take the fog, ground, grid and lighting colors from the active theme in `src/themes.ts`.
4. WHEN the user starts a new run while a previous run is displayed, THE Scene SHALL remove all Buildings and restore the empty Plot before the Intro_Sequence begins.

### Requirement 3: Pumpkin Intro Sequence

**User Story:** As a viewer, I want the pumpkin to fly in, face me, and turn away, so that the start of execution feels like a deliberate cinematic moment.

#### Acceptance Criteria

1. WHEN a run starts, THE Scene SHALL play the Intro_Sequence in this order: the Pumpkin flies in from the distance, stops facing the camera, turns its back to the camera.
2. WHEN the Pumpkin stops facing the camera, THE Scene SHALL hold that pose for a duration between 0.8 and 1.5 seconds.
3. WHEN the Pumpkin completes its turn, THE Code_Lab SHALL begin playback of the Trace or the Scan_Order at Execution_Start.
4. THE Code_Lab SHALL NOT begin playback of any Trace event or scan step before Execution_Start.
5. WHILE Reduced_Motion is true, THE Scene SHALL shorten the Intro_Sequence to a total duration of at most 1.0 second and omit the fly-in travel animation.
6. WHEN the user selects a skip control during the Intro_Sequence, THE Code_Lab SHALL jump to Execution_Start.
7. THE Code_Lab SHALL provide a label for the skip control through `t()`.
8. WHILE Reduced_Motion is false, THE Intro_Sequence SHALL last at most 4 seconds in total from run start to Execution_Start, including the 0.8 to 1.5 second hold required by criterion 2.

### Requirement 4: Trace-Driven Construction of Snippet Buildings

**User Story:** As a user, I want each building to appear only when its function first runs, so that the city shows the real execution order.

#### Acceptance Criteria

1. WHILE a snippet run is being played, THE Scene SHALL render a function Building only after the first Enter_Event for that function id has been played.
2. THE Scene SHALL create function Buildings in First_Enter_Order.
3. WHEN a function id occurs in a later Enter_Event after its first, THE Scene SHALL keep the existing Building and SHALL NOT create a second Building for that id.
4. IF a function is declared in the source but never appears in an Enter_Event, THEN THE Scene SHALL NOT render a Building for that function.
5. WHEN the Trace contains an Enter_Event whose id is not in `SnippetRun.report.functions`, THE Scene SHALL ignore that event for Building creation.
6. WHEN an Enter_Event is played, THE Scene SHALL raise the Building through the Construction_Stages `scaffold`, `floors`, `lights` in that order, rising from the ground.
7. WHEN an Enter_Event is played for a function with no Building yet, THE Pumpkin SHALL fly toward that Building's position while the Building is rising.
8. THE Code_Lab SHALL play Enter_Events in the order in which they appear in the Trace.
9. WHEN the Trace is empty and the run outcome is `ok`, THE Scene SHALL construct a single top-level Building labeled through `t('lab.topLevel')`.
10. WHEN a failure occurs outside any function, THE Scene SHALL construct the top-level Building at the moment the failure is played.
11. WHEN a `SnippetRun` is loaded, THE Code_Lab SHALL classify each Enter_Event as an Ignored_Event or not, based only on whether its id is a member of `SnippetRun.report.functions`.
12. THE Code_Lab SHALL keep the Ignored_Event classification of each Enter_Event independent of the playback position and play state.

### Requirement 5: Collapse During Construction

**User Story:** As a user, I want a crashing function's building to break while it is still being built, so that I see the failure at the moment it happened.

#### Acceptance Criteria

1. WHEN playback reaches the `throw` event of the Failing_Building, THE Scene SHALL start the Collapse of that Building at its current Construction_Stage.
2. WHILE the Failing_Building is in a Construction_Stage before `lights`, THE Scene SHALL NOT advance that Building to a later Construction_Stage after its Collapse has started.
3. WHEN the Collapse of the Failing_Building starts, THE Scene SHALL stop constructing any Building that has not yet been created.
4. THE Scene SHALL show cracks (fracture veins) on the Failing_Building before the Building falls apart.
5. WHEN the run fails with an outcome of `loop`, `hang`, `unresponsive`, `error` or `assert`, THE Scene SHALL collapse the Failing_Building at the Trace position where the failure was recorded.
6. WHEN a Building has completed all Construction_Stages and no failure is recorded for it, THE Scene SHALL display that Building as healthy.
7. WHILE Reduced_Motion is true, THE Scene SHALL replace camera shake and rapid tremor with a static crack overlay and a final collapsed model.
8. WHEN a run outcome is `syntax`, THE Scene SHALL construct the top-level Building and collapse it immediately.
9. THE Scene SHALL show cracks (fracture veins) on every Failing_Building.
10. THE Scene SHALL show the cracks of a Failing_Building independent of whether that Building falls apart.
11. WHEN a run with outcome `ok` finishes playback, THE Scene SHALL play the Healed_Ending: the Pumpkin's victory lap, then the wink, then the sleep.
12. THE Code_Lab SHALL map its final phase for a run with outcome `ok` to the HEALED behaviour of the Pumpkin.
13. IF the run outcome is not `ok`, THEN THE Scene SHALL NOT play the Healed_Ending.
14. WHEN a Static_Scan completes AND no file Building has a finding of severity `error`, THE Scene SHALL play the Healed_Ending (victory lap, wink, sleep) and SHALL show no Building in the Healed_State.
15. IF a Static_Scan completes with at least one file Building that has a finding of severity `error`, THEN THE Scene SHALL NOT play the victory lap.

### Requirement 6: Autopsy Card Anchored in 3D

**User Story:** As a user, I want the autopsy card to float above the ruin, so that I can connect the explanation to the collapsed building.

#### Acceptance Criteria

1. WHEN the Collapse of a Failing_Building completes, THE Scene SHALL display the Autopsy_Card anchored in 3D space above that Building.
2. THE Autopsy_Card SHALL display a title, a what section, a why section and a fix section.
3. THE Autopsy_Card SHALL display three buttons labeled "Go to code", "Fix with Kiro" and "Proof".
4. WHILE the camera moves, THE Autopsy_Card SHALL remain attached to its anchor point above the Failing_Building.
5. IF the anchor point is outside the viewport, THEN THE Autopsy_Card SHALL clamp to the nearest viewport edge and SHALL remain readable.
6. WHEN the user selects "Fix with Kiro", THE Code_Lab SHALL copy the Kiro_Fix_Prompt to the clipboard and show a copied confirmation.
7. WHEN the user selects "Proof", THE Code_Lab SHALL show the evidence for the failure, consisting of the recorded Trace events and the failing line, labeled as Observed Evidence and kept separate from the why section labeled as Probable Cause. Running a regression test as proof is out of scope for this spec and will come in a separate spec.
8. WHEN the user selects the close control on the Autopsy_Card, THE Code_Lab SHALL hide the card until the user selects the Failing_Building again.
9. THE Autopsy_Card SHALL NOT occupy the fixed bottom panel position used by the current CrashCard.
10. IF the clipboard write fails, THEN THE Code_Lab SHALL display an error message through `t()` and keep the Autopsy_Card open.
11. WHEN the Autopsy_Card appears, THE Code_Lab SHALL hide the CrashCard.
12. WHILE the Autopsy_Card is visible, THE Code_Lab SHALL show no CrashCard.

### Requirement 7: Read-Only Code Viewer

**User Story:** As a user, I want "Go to code" to open the source at the failing line, so that I can see exactly where the failure happened.

#### Acceptance Criteria

1. WHEN the user selects "Go to code", THE Code_Lab SHALL open the Code_Viewer in the app.
2. THE Code_Viewer SHALL display the source with syntax highlighting.
3. THE Code_Viewer SHALL be read-only and SHALL NOT accept text edits.
4. WHEN the Code_Viewer opens, THE Code_Viewer SHALL scroll the failing line into view and highlight that line.
5. THE Code_Viewer SHALL display line numbers that equal the line numbers of the original, uninstrumented source.
6. IF the autopsy has no failing line, THEN THE Code_Viewer SHALL open at the first line of the Failing_Building's source and display no line highlight.
7. WHERE the run is a Static_Scan, THE Code_Viewer SHALL display the content of the selected file at the line of the first error finding.
8. WHEN the user selects the close control of the Code_Viewer, THE Code_Lab SHALL return to the Scene with the Autopsy_Card unchanged.
9. THE Code_Viewer SHALL expose the highlighted line to assistive technology by an accessible label provided through `t()`.
10. WHERE the run is a Static_Scan, THE Code_Viewer SHALL highlight the line of the first error finding with the same visible highlight used for a failing line.
11. WHERE the run is a Static_Scan, THE Code_Viewer SHALL scroll the line of the first error finding into view.

### Requirement 8: District-by-District Construction for Static Scans

**User Story:** As a user scanning a GitHub repo or ZIP, I want districts to rise one after another, so that I can see the project grow and where it breaks.

#### Acceptance Criteria

1. WHEN a Static_Scan result is played, THE Scene SHALL construct file Buildings in Scan_Order.
2. WHEN a Static_Scan result is played, THE Scene SHALL finish constructing all Buildings of one District before constructing the first Building of the next District.
3. WHEN a file Building has at least one finding of severity `error`, THE Scene SHALL collapse that Building during its construction.
4. WHEN a file Building has no finding of severity `error`, THE Scene SHALL complete its Construction_Stages and show it as healthy or risky according to its worst finding severity.
5. WHILE a Static_Scan is played, THE Pumpkin SHALL fly to each District in Scan_Order.
6. WHEN the project contains more than 60 files, THE Scene SHALL limit each Building's construction time so that the whole playback lasts at most 30 seconds.
7. WHEN the user selects a file Building that has been constructed, THE Code_Lab SHALL show the card for that file.
8. WHEN the pointer hovers a Building or a Building has keyboard focus in a Static_Scan project, THE Scene SHALL show a `t()` label that names the Building's state as scan result, not as runtime result.
9. THE Autopsy_Card and the Legend SHALL name the state of a Static_Scan Building as scan result, not as runtime result.

### Requirement 9: Non-Overlapping City Layout

**User Story:** As a user, I want buildings never to overlap or move once placed, so that the city stays readable at any size.

#### Acceptance Criteria

1. FOR ALL Building counts from 1 to 300, THE City_Layout SHALL assign Footprints in which no two Footprints overlap.
2. THE City_Layout SHALL assign every Building a finite position.
3. THE City_Layout SHALL compute positions from the complete set of Buildings of the run before the first Building is constructed, so that a Building's position does not change when later Buildings appear.
4. WHEN the same ordered list of Buildings is given twice, THE City_Layout SHALL return identical positions (determinism).
5. THE City_Layout SHALL place Buildings of the same District in the same block.
6. FOR ALL Building counts from 1 to 300, THE City_Layout SHALL return a radius large enough to contain every Footprint.

### Requirement 10: Instrumentation Preserves Line Count

**User Story:** As a user, I want reported line numbers to match my source, so that the autopsy and the code viewer point at the right line.

#### Acceptance Criteria

1. FOR ALL parseable source programs, THE Instrumenter SHALL return code with the same number of lines as the input source.
2. FOR ALL parseable source programs, THE Instrumenter SHALL keep each original statement on its original line number.
3. WHEN the source contains a function id with characters that need escaping, THE Instrumenter SHALL emit the id as an escaped string literal that adds no line break.
4. FOR ALL parseable source programs, THE Instrumenter SHALL emit an enter hook for each named function exactly once in that function's body.

### Requirement 11: Playback Fidelity and Serialization Parity

**User Story:** As a user, I want the animation to be a faithful replay of what happened, so that I can trust the scene.

#### Acceptance Criteria

1. THE Code_Lab SHALL derive the construction timeline only from `SnippetRun.events` and `SnippetRun.failure` for snippet runs, and only from the project file reports for Static_Scans.
2. WHEN the same `SnippetRun` is played twice, THE Code_Lab SHALL produce the same sequence of Building creations and collapses.
3. WHEN a `SnippetRun` is serialized with `JSON.stringify` and parsed back with `JSON.parse`, THE Code_Lab SHALL produce the same sequence of Building creations and collapses for the parsed `SnippetRun` as for the original.
4. THE Scene SHALL label the Autopsy_Card sections so that Observed Evidence (Trace facts) and Probable Cause (inference) remain separate.
5. THE Code_Lab SHALL NOT mark a Building as healed from a source edit alone.
6. WHEN the user selects "Run again", THE Code_Lab SHALL replay the Intro_Sequence and construction from the empty Plot.
7. WHEN the user starts a new run while playback is in progress, THE Code_Lab SHALL cancel the previous playback and its pending timers before starting the new one.
8. WHEN an Apply_Fix_Run has the outcome `ok` AND the previous run had a Previous_Collapsed_Building, THE Scene SHALL rebuild that Building through the Construction_Stages and show it in the Healed_State.
9. WHEN the Scene shows the Healed_State, THE Scene SHALL play the Heal_Ring sweep around the rebuilt Building and use the color `useSettings().theme.healed`.
10. IF an Apply_Fix_Run has no Previous_Collapsed_Building, or there was no previous run, THEN THE Scene SHALL show the regular healthy ending and SHALL NOT play the Heal_Ring.
11. IF an Apply_Fix_Run has an outcome other than `ok`, THEN THE Scene SHALL NOT show the Healed_State.
12. THE Code_Lab SHALL base the Healed_State on the real execution result of the fixed sample in the Sandbox, consistent with criterion 5.
13. WHEN the user edits the source without starting a run, THE Code_Lab SHALL keep every Building out of the Healed_State.
14. WHEN a run is an Apply_Fix_Run with outcome `ok` AND the function id of the Previous_Collapsed_Building is not created by the new run because the fix renamed or removed that function, THE Scene SHALL show the regular healthy ending, SHALL show no Building in the Healed_State and SHALL NOT show the Heal_Ring.
15. WHEN the Scene rebuilds the Previous_Collapsed_Building in the Healed_State, THE Scene SHALL place the rebuilt Building at the position assigned by the City_Layout of the new run, which need not equal its position in the previous run.

### Requirement 12: Respect Settings

**User Story:** As a user with preferences, I want the new scene to follow my theme, building style, motion and sound settings, so that it fits my setup.

#### Acceptance Criteria

1. THE Scene SHALL read all new colors from `useSettings().theme` and SHALL NOT hardcode hex values in new components or scene code.
2. THE Scene SHALL render Construction_Stages and Collapse in each of the three Building styles `cyber`, `gothic` and `manor`.
3. THE Scene SHALL render correctly under each of the four themes `midnight`, `bloodmoon`, `graveyard` and `toxic`.
4. WHILE Reduced_Motion is true, THE Scene SHALL skip the long animations (fly-in travel, per-stage rise easing, camera shake, rapid tremor, continuous particle motion) and show the final state of each step.
5. WHILE Reduced_Motion is true, THE Code_Lab SHALL complete playback of any run within 5 seconds.
6. WHILE `Settings.sound` is off, THE SFX SHALL play no audio.
7. WHEN a Building construction starts, a Building completes, a Building collapses, or the Intro_Sequence reaches Execution_Start, THE SFX SHALL play a distinct cue.
8. WHILE `Settings.spiders` is off, THE Code_Lab SHALL hide spider decorations on the new Input_Panel and Autopsy_Card.
9. THE Code_Lab SHALL route all new user-visible text through `t()`, including `aria-label`, `title`, placeholders and Legend text.
10. THE `en` and `tr` dictionaries in `src/i18n.ts` SHALL contain every new key.
11. WHEN `Settings.lang` changes, THE Autopsy_Card SHALL display its title, what, why and fix in the selected language.
12. WHEN two or more Cue_Events occur within SFX_OVERLAP_WINDOW_MS of each other, THE SFX SHALL play exactly one cue for that group.
13. WHEN two or more Cue_Events overlap, THE SFX SHALL choose the cue of the Cue_Event with the highest priority in this order: Collapse, then Execution_Start, then Building completes, then construction starts.
14. WHEN a Cue_Event has no other Cue_Event within SFX_OVERLAP_WINDOW_MS, THE SFX SHALL play the cue distinct to that Cue_Event type.
15. WHILE Reduced_Motion is true, THE Scene SHALL skip the victory lap of the Healed_Ending and show the Pumpkin directly in the Sleeping_Pose.
16. WHILE Reduced_Motion is true, THE Scene SHALL show the Healed_State without the Heal_Ring sweep animation and with a static ring marker.

### Requirement 13: Accessibility and Legend

**User Story:** As a user who cannot rely on color or motion, I want the states to be distinguishable and explained, so that I can follow the scene.

#### Acceptance Criteria

1. THE Code_Lab SHALL hide the Legend by default and SHALL provide the Legend_Button, with an accessible label provided through `t()`, to open and close the Legend. The Legend explains the states not yet built, under construction, healthy, risky and collapsed.
2. THE Scene SHALL distinguish the states healthy, risky and collapsed by shape or text as well as by color.
3. WHILE a Building is under construction and the pointer hovers that Building or that Building has keyboard focus, THE Scene SHALL show the Building's Construction_Stage name through a text label provided through `t()`.
4. THE Input_Panel, the Autopsy_Card and the Code_Viewer SHALL be operable by keyboard alone, with a visible focus indicator.
5. WHEN the Autopsy_Card appears, THE Code_Lab SHALL announce the title through an `aria-live` region.
6. WHILE no pointer hovers a Building and that Building has no keyboard focus, THE Scene SHALL hide the Construction_Stage name of that Building.
7. THE Scene SHALL distinguish the Healed_State from the healthy state by a ring marker and a text label provided through `t()`, as well as by color.
8. WHILE a Building in the Healed_State is hovered or has keyboard focus, THE Scene SHALL show a `t()` label that names the Healed_State.
9. THE Legend SHALL explain the Healed_State in addition to the states listed in criterion 1.

### Requirement 14: Scope Protection

**User Story:** As a maintainer, I want this feature not to alter unrelated flows, so that the race case keeps working.

#### Acceptance Criteria

1. THE Code_Lab changes SHALL NOT modify the behavior or rendering of `RaceStudio.tsx`.
2. WHEN `npm run build:web` runs, THE build SHALL complete with no TypeScript errors.
3. WHEN `npm run test:race` runs, THE test SHALL produce the same result as before this feature.

### Requirement 15: Test Tooling for the Engine and Layout

**User Story:** As a maintainer, I want a property-based test setup for the engine and layout logic, so that the correctness properties are checked automatically.

#### Acceptance Criteria

1. THE Test_Runner SHALL be installed in `apps/web`, because `apps/web` has no test runner yet.
2. WHEN `npm run test:engine` is run from the repository root, THE Test_Runner SHALL execute all Vitest and fast-check tests once, without watch mode, and exit with a non-zero code if any test fails.
3. THE Test_Runner SHALL run each property-based test with at least 100 generated cases (fast-check `numRuns` of 100 or more).
4. THE Test_Runner SHALL carry in each property-based test a comment tag that references the property number from the Correctness Properties section.
5. THE layout, instrumentation and schedule logic under test SHALL be pure functions that run in Node without WebGL or a browser.
6. WHEN a test fails during `npm run test:engine`, THE Test_Runner SHALL execute all remaining tests to completion.
7. WHEN `npm run test:engine` finishes with one or more failed tests, THE Test_Runner SHALL report every failure and then exit with a non-zero code.

## Correctness Properties for Property-Based Testing

These properties guide the design's testing section. Each maps to the requirements listed. Each property title carries a marker: (Required) properties map to required PBT tasks, and (Optional) properties map to optional PBT tasks marked with the `*` convention in the tasks phase.

1. **Build order equals first-enter order (Required)** (Req 4.1, 4.2, 4.3). FOR ALL generated Traces, the sequence of Building creations equals First_Enter_Order restricted to ids declared in the report.
2. **No Building before its first enter (Optional)** (Req 4.1, 4.4). FOR ALL generated Traces and playback positions k, the set of rendered Buildings equals the ids of Enter_Events with index at most k.
3. **No overlapping Footprints (Required)** (Req 9.1). FOR ALL Building lists with length 1 to 300 and arbitrary widths, heights and districts, no two Footprints overlap.
4. **Layout stability (Required)** (Req 9.3, 9.4). FOR ALL Building lists, `layoutCity(list)` equals `layoutCity(list)` run again, and the position of a Building is the same whether or not the playback has reached it.
5. **Instrumentation preserves line count (Required)** (Req 10.1, 10.2). FOR ALL parseable programs, `instrument(parse(src))` has the same number of `\n` as `src`.
6. **Instrumentation is semantically hooked (Optional)** (Req 10.4). FOR ALL parseable programs, the count of `__vv.enter(` hooks equals the number of named functions.
7. **District contiguity (Optional)** (Req 8.2). FOR ALL project file lists, the construction order never returns to a District after leaving it.
8. **Scan order is a permutation (Optional)** (Req 8.1). FOR ALL project file lists, the construction order is a permutation of the files, sorted by path within a District.
9. **Collapse timing (Required)** (Req 5.1, 5.3). FOR ALL Traces with a failure, no Building is created after the Failing_Building's collapse start.
10. **Replay determinism (Optional)** (Req 11.2, 11.3). FOR ALL `SnippetRun` values, playing the run twice, or serializing it with `JSON.stringify` and parsing it with `JSON.parse` before playing, yields the same event sequence of Building creations and collapses (round-trip property).
11. **Reduced-motion bound (Optional)** (Req 12.5). FOR ALL runs with Reduced_Motion true, the computed playback schedule has a total duration of at most 5 seconds.
12. **Scan duration cap (Optional)** (Req 8.6). FOR ALL project file lists, the computed playback schedule has a total duration of at most 30 seconds.
13. **i18n parity (Required)** (Req 12.10). FOR ALL keys of the `en` dictionary, the `tr` dictionary has the same key, and every `{param}` placeholder in `en` appears in `tr`.
14. **Anchor clamping (Optional)** (Req 6.5). FOR ALL anchor positions and viewport sizes, the clamped card position lies inside the viewport.
15. **Intro duration bound (Optional)** (Req 3.8). FOR ALL generated Intro_Sequence schedules with Reduced_Motion false, the total duration from run start to Execution_Start is at most 4 seconds and the hold is between 0.8 and 1.5 seconds.
16. **SFX cue selection (Optional)** (Req 12.12, 12.13, 12.14). FOR ALL lists of Cue_Events with timestamps, the cue selection yields one cue per group of events within SFX_OVERLAP_WINDOW_MS, and that cue belongs to the highest-priority event type in the group.
17. **Healed state requires fixed ok run (Optional)** (Req 11.8, 11.10, 11.11, 11.13). FOR ALL runs, a Building is in the Healed_State only if `fixed = true`, the run outcome is `ok`, and the id of that Building equals the id of the Previous_Collapsed_Building.
