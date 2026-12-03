# Structure

```
apps/web/                 React + Three.js studio (Vite)
  src/
    App.tsx, RaceStudio.tsx, main.tsx   Entry and top-level views
    components/           UI panels (CrashCard, FirstDivergencePanel, TimelineScrubber, VerificationModal, ...)
    three/                3D scene (CityStage, ServiceTower, KiroLanternPumpkin, ConduitPulses, Atmosphere, ...)
    engine/               Parse, instrument, run (web worker), analyze and explain code traces
    audio/                Sound effects and phase sounds
    data/recorded-case.json   Recorded trace for REPLAY mode
    i18n.ts, themes.ts, settings.tsx, types.ts
packages/
  probe/src/index.js      Runtime probe: AsyncLocalStorage context, checkpoint(), WebSocket events
  mcp-server/src/index.js Kiro MCP server: get_crash_autopsy, verify_exorcism
examples/haunted-api/
  src/                    CheckoutService, InventoryService, OrdersService, server, runner, store, patchManager, recordCase
  test/race.test.js       Concurrency regression test
.kiro/
  steering/               Architecture, MCP contract, Three.js visual rules, plus these files
  specs/vivisect/         Requirements (EARS), design, tasks
  hooks/                  verify-regression-on-save.json (runs on edits to InventoryService.js / CheckoutService.js)
  settings/mcp.json       MCP server registration
.vivisect/latest-autopsy.json   Generated autopsy output read by the MCP server
```

## Placement rules

- 3D components go in `apps/web/src/three/`, 2D UI in `components/`, analysis logic in `engine/`.
- Shared types go in `apps/web/src/types.ts`. User-facing strings go through `i18n.ts`.
- New probe or MCP behavior goes in `packages/`. Keep the example API free of UI concerns.
