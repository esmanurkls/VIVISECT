# Product

Vivisect turns running code into a haunted 3D city. Every function or file becomes a building. When code crashes, its building collapses and an autopsy card explains what happened, why, on which line, and how to fix it. Built for Kiroween 2026 (Frankenstein category).

## Code Lab (core product)

`apps/web/src/components/CodeStudio.tsx`. Users feed it code in three ways:

1. **Paste JS/TS.** The code really runs in a Web Worker sandbox (`engine/run.ts`, `engine/runner.worker.ts`), not a simulation.
2. **Built-in sample bugs** (`engine/samples.ts`): race, loop, null, recursion and others.
3. **Scan a public GitHub repo or upload a ZIP.** Static analysis only (`engine/analyze.ts`, `engine/sources.ts`). Each file becomes a building.

Pipeline: `parse` -> `instrument` -> `run` or `analyze` -> `explain`. Findings and autopsies are produced by `engine/explain.ts` and `engine/copy.ts`.

The `Kiro-Lantern` pumpkin flies the execution path. Its fuel trail is the system's health. A risky building can be clicked to see why. A collapsed building holds the autopsy.

## Flagship live demo: Race case

`RaceStudio.tsx` plus `examples/haunted-api`. Two concurrent orders read `stock = 1` across an unguarded `await`, leaving `stock = -1`. Users can trigger it live, scrub the timeline to the first divergence, compare `req_A` and `req_B` side by side, and see **Observed Evidence** separate from **Probable Cause**.

The Kiro MCP server (`packages/mcp-server`) exposes `get_crash_autopsy` and `verify_exorcism`. A fix counts as healed only after the real `node --test` regression passes.

Two modes: `LIVE` (WebSocket from the probe) and `RECORDED / REPLAY` (`recorded-case.json`).

## Related steering

`architecture.md` (replay truthfulness), `mcp-contract.md` (MCP schemas), `threejs-visuals.md` (themes and scene), `i18n.md` (bilingual text).
