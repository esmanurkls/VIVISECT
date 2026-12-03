# Tech Stack

- npm workspaces monorepo (`packages/*`, `examples/*`, `apps/*`). All packages are ES modules (`"type": "module"`).
- Backend, probe, MCP server and example API: plain JavaScript on Node.js. Tests use the built-in `node --test` runner.
- MCP server: `@modelcontextprotocol/sdk`, registered in `.kiro/settings/mcp.json`.
- Web app (`apps/web`): React 18, TypeScript 5 (strict, `tsc -b`), Vite 5, Tailwind CSS 3, Three.js 0.170 with `@react-three/fiber` 8, `drei` and `postprocessing`.

## Commands (run from repo root)

| Command | Purpose |
|---|---|
| `npm install` | Install all workspaces |
| `npm run dev:web` | Vite dev server (strict port 5199) |
| `npm run dev:api` | Haunted API plus WebSocket probe (`http://localhost:7778`) |
| `npm run test:race` | Race regression test. Fails before the patch (`acceptedCount=2, finalStock=-1`), passes after (`1 accepted, 1 rejected, stock 0`) |
| `npm run record:case` | Re-record the trace bundle used by `RECORDED` mode |
| `npm run build:web` | Type-check and build the web app |

## Conventions

- Use `probe.checkpoint(service, stage, snapshot, status)` for state capture. Propagate only `{ traceId, reqLabel }` via `AsyncLocalStorage`.
- Never mark a service healed from a file edit alone. Require a real test run.
- Every scene state must work in both `LIVE` and `RECORDED` modes.
- Fix the race with `withSkuLock` in `InventoryService`. Do not weaken or edit `race.test.js` to make it pass.
- Do not edit `apps/web/dist`, `node_modules`, or `.vivisect/latest-autopsy.json` by hand. The last one is generated output.
- Follow `threejs-visuals.md` for themes (`src/themes.ts`), building styles, settings and the legend. Follow `i18n.md` for all UI text.
